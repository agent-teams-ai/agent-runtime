import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { delimiter, dirname, isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";

type Row = Record<string, unknown>;
type Result = { code: number | null; signal: string | null; error: string | null; stdout: string; stderr: string };
type Run = (label: string, executable: string, args: string[], cwd: string) => Promise<Result>;
type FileFact = { path: string; mode: number; digest: string; blob: string };
type Snapshot = { revision: string; tree: string; status: string; index: string; files: FileFact[] };
type Context = {
  root: string; driver: string; source: string; compatibility: string; evidence: string;
  node24: string; node26: string; pnpm: string; run: Run;
};

const sourceRevision = "578bbe70bdc8b85633fe5c94cfe69174722d3860";
const sourceTree = "945a5282b0ec93032a8f253cdd3df33b9165452a";
const sourceLockBlob = "b3085e447fe2075b30c00a2cf095eb8460b37cfd";
const sourceLockDigest = "sha256:5f00ad2f824992d467f9cd7e15e67e3934b7a4bce2339630eaf1839159900b7c";
const diagnosticRef = "refs/heads/diagnostic/runtime-host-advisory-lock-20261129";
const addedPaths = [
  ".github/workflows/runtime-host-lock-refresh.yml",
  "scripts/diagnostics/runtime-host-lock-refresh.ts",
  "scripts/diagnostics/eslint-minimatch-compatibility.ts",
  "tsconfig.runtime-host-lock-refresh.json",
].toSorted();
const removedCoordinates = ["minimatch@10.2.6"] as const;
const overrideScope = { "eslint@10.3.0>minimatch": "11.0.9" } as const;
const edgeChanges = [
  ["eslint@10.3.0(supports-color@8.1.1)", "dependencies", "minimatch", "10.2.6", "11.0.9"],
] as const;
const sha256 = (bytes: Uint8Array | string): string =>
  "sha256:" + createHash("sha256").update(bytes).digest("hex");
const gitBlob = (bytes: Buffer): string =>
  createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
const object = (value: unknown): Row => {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Row;
};
const text = (value: unknown): string => { assert.equal(typeof value, "string"); return value as string; };
const json = (bytes: Buffer): Row => object(JSON.parse(bytes.toString("utf8")));
const saveJson = async (path: string, value: unknown): Promise<void> =>
  writeFile(path, JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });

function commandRunner(evidence: string): Run {
  let sequence = 0;
  return async (label, executable, args, cwd) => {
    assert.match(label, /^[a-z0-9-]+$/u);
    const startedAt = new Date().toISOString();
    const result = await new Promise<Result>((complete) => {
      execFile(executable, args, {
        cwd, env: { ...process.env,
          ...(isAbsolute(executable) ? { PATH: dirname(executable) + delimiter + text(process.env["PATH"]) } : {}),
        }, encoding: "utf8", maxBuffer: 32 * 1024 * 1024,
        timeout: 30 * 60 * 1000,
      }, (error, stdout, stderr) => complete({
        code: error === null ? 0 : typeof error.code === "number" ? error.code : null,
        signal: error?.signal ?? null, error: error?.message ?? null, stdout, stderr,
      }));
    });
    await saveJson(join(evidence, "commands", String(++sequence).padStart(3, "0") + "-" + label + ".json"), {
      executable, args, cwd, startedAt, finishedAt: new Date().toISOString(), ...result,
    });
    assert.equal(result.signal, null, label + " received a signal.");
    assert.equal(result.code, 0, label + ": " + result.stderr.slice(-4000) + result.stdout.slice(-4000));
    return result;
  };
}
async function git(context: Context, label: string, args: string[], cwd: string): Promise<string> {
  return (await context.run(label, "git", args, cwd)).stdout;
}
function contained(root: string, path: string): string {
  assert.ok(path.length > 0 && !isAbsolute(path) && !path.includes("\\") && !path.includes("\0"));
  assert.ok(!path.split("/").some((part) => part === "" || part === "." || part === ".."));
  const result = resolve(root, path);
  assert.ok(result.startsWith(root + sep));
  return result;
}
async function snapshot(context: Context, label: string, root: string): Promise<Snapshot> {
  const paths = (await git(context, label + "-paths",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], root)).split("\0").filter(Boolean).toSorted();
  assert.equal(new Set(paths).size, paths.length);
  assert.ok(paths.length > 0 && paths.length <= 20000);
  const files: FileFact[] = [];
  for (const path of paths) {
    const location = contained(root, path);
    const before = await lstat(location, { bigint: true });
    assert.ok(before.isFile() && !before.isSymbolicLink(), "Unexpected source object: " + path);
    const bytes = await readFile(location);
    const after = await lstat(location, { bigint: true });
    for (const field of ["dev", "ino", "size", "mtimeNs", "ctimeNs"] as const) assert.equal(after[field], before[field]);
    files.push({ path, mode: Number(before.mode & 0o777n), digest: sha256(bytes), blob: gitBlob(bytes) });
  }
  const result = {
    revision: (await git(context, label + "-head", ["rev-parse", "HEAD"], root)).trim(),
    tree: (await git(context, label + "-tree", ["rev-parse", "HEAD^{tree}"], root)).trim(),
    status: await git(context, label + "-status", ["status", "--porcelain=v1", "-z", "--untracked-files=all"], root),
    index: sha256(await git(context, label + "-index", ["ls-files", "--stage", "-z"], root)),
    files,
  };
  await saveJson(join(context.evidence, "inventories", label + ".json"), result);
  return result;
}
function assertOnlyLockChanged(original: Snapshot, actual: Snapshot, lock: Buffer): void {
  const expected = structuredClone(original);
  expected.status = " M pnpm-lock.yaml\0";
  const file = expected.files.find((entry) => entry.path === "pnpm-lock.yaml");
  assert.ok(file); assert.equal(file.mode, 0o644);
  file.digest = sha256(lock); file.blob = gitBlob(lock);
  assert.deepEqual(actual, expected, "The Host refresh changed something outside the one lockfile.");
}
function parseLock(bytes: Buffer): Row {
  assert.ok(bytes.length > 0 && bytes.length <= 2 * 1024 * 1024);
  const source = bytes.toString("utf8");
  assert.deepEqual(Buffer.from(source, "utf8"), bytes);
  const document = parseDocument(source, { uniqueKeys: true, version: "1.2" });
  assert.deepEqual(document.errors, []);
  const value: unknown = document.toJS({ maxAliasCount: 0 });
  return object(value);
}
function exactGraphDelta(beforeBytes: Buffer, afterBytes: Buffer): void {
  const before = parseLock(beforeBytes), after = parseLock(afterBytes), expected = structuredClone(before);
  assert.equal(before["lockfileVersion"], "9.0");
  assert.equal(after["lockfileVersion"], "9.0");
  assert.equal(beforeBytes.includes("#"), false, "The exact original lock is comment-free.");
  assert.equal(afterBytes.includes("#"), false, "Unexpected new lockfile comments.");
  assert.equal(Object.hasOwn(before, "overrides"), false);
  expected["overrides"] = overrideScope;
  const packages = object(expected["packages"]), snapshots = object(expected["snapshots"]);
  const replacement = object(packages["minimatch@11.0.9"]);
  assert.equal(object(replacement["resolution"])["integrity"],
    "sha512-KCFkfyjqerNlSstjlhIGNXIKZGA/6O4V4RlhZ+Dsr621SPPw0mzlypE9D9ZOoPiVefHID+j7/XuMMlqfD/F60Q==");
  assert.ok(Object.hasOwn(snapshots, "minimatch@11.0.9"));
  for (const key of removedCoordinates) {
    assert.ok(Object.hasOwn(packages, key)); assert.ok(Object.hasOwn(snapshots, key));
    delete packages[key]; delete snapshots[key];
  }
  for (const [key, section, name, beforeVersion, afterVersion] of edgeChanges) {
    const edges = object(object(snapshots[key])[section]);
    assert.equal(edges[name], beforeVersion); edges[name] = afterVersion;
  }
  assert.deepEqual(after, expected,
    "pnpm resolved changes outside the exact ESLint override, one removed vulnerable coordinate and one incoming edge.");
}
async function prerequisites(context: Context): Promise<{ source: Snapshot; compatibility: Snapshot; lock: Buffer }> {
  assert.equal(process.platform, "linux"); assert.equal(process.arch, "x64");
  assert.equal(process.versions.node, "26.11.1");
  assert.equal(process.env["GITHUB_ACTIONS"], "true");
  assert.equal(process.env["GITHUB_REPOSITORY"], "agent-teams-ai/agent-runtime");
  assert.equal(process.env["GITHUB_REPOSITORY_ID"], "1314129620");
  assert.equal(process.env["GITHUB_EVENT_NAME"], "push"); assert.equal(process.env["GITHUB_REF"], diagnosticRef);
  assert.equal((await git(context, "driver-head", ["rev-parse", "HEAD"], context.driver)).trim(), process.env["GITHUB_SHA"]);
  const delta = (await git(context, "driver-file-census",
    ["diff", "--name-status", "--no-renames", sourceRevision, "HEAD", "--"], context.driver))
    .trim().split("\n").filter(Boolean).map((line) => line.split("\t"));
  assert.deepEqual(delta, addedPaths.map((path) => ["A", path]));
  for (const [label, node, version] of [["node24", context.node24, "v24.21.0"], ["node26", context.node26, "v26.11.1"]] as const) {
    assert.equal((await context.run(label + "-version", node, ["--version"], context.root)).stdout.trim(), version);
    assert.equal((await context.run(label + "-pnpm-version", node, [context.pnpm, "--version"], context.source)).stdout.trim(), "11.18.0");
    assert.equal((await context.run(label + "-store", node, [context.pnpm, "config", "get", "store-dir"], context.source)).stdout.trim(),
      await realpath(join(context.root, "pnpm-store")));
  }
  const source = await snapshot(context, "source-before", context.source);
  const compatibility = await snapshot(context, "compatibility-before", context.compatibility);
  assert.equal(source.revision, sourceRevision); assert.equal(source.tree, sourceTree); assert.equal(source.status, "");
  assert.deepEqual(compatibility, source);
  const manifest = json(await readFile(join(context.source, "package.json")));
  assert.equal(manifest["packageManager"], "pnpm@11.18.0");
  assert.equal(await readFile(join(context.source, ".node-version"), "utf8"), "26.11.1\n");
  const lock = await readFile(join(context.source, "pnpm-lock.yaml"));
  assert.equal(sha256(lock), sourceLockDigest); assert.equal(gitBlob(lock), sourceLockBlob);
  await writeFile(join(context.evidence, "inputs", "source-pnpm-lock.yaml"), lock, { flag: "wx", mode: 0o600 });
  return { source, compatibility, lock };
}
async function exportCandidate(context: Context, bytes: Buffer): Promise<void> {
  assert.ok(bytes.length <= 2 * 1024 * 1024);
  const manifest = Buffer.from(JSON.stringify({
    schemaVersion: 1, outcome: "host-lock-candidate-validated",
    repository: "agent-teams-ai/agent-runtime", sourceRevision, sourceTree, sourceLockBlob, sourceLockDigest,
    packageManager: "pnpm@11.18.0", resolutionRuntime: "26.11.1", strictFrozenInstallRuntimes: ["26.11.1", "24.21.0"],
    removedCoordinates, overrideScope, edgeChanges,
    file: { path: "pnpm-lock.yaml", mode: "100644", bytes: bytes.length, sha256: sha256(bytes), gitBlob: gitBlob(bytes) },
    generatedBy: "ordinary pnpm install with one exact Host override; no lockfile graph edits",
    allOtherTrackedBytesAndModes: "unchanged", sourceIndexAndHead: "unchanged",
    managedTransition: "not-executed", combinedHostAndManagedRollback: "not-executed",
    nativeProductGates: "not-executed", publishOrResumeAuthority: false,
  }, null, 2) + "\n");
  await writeFile(join(context.evidence, "candidate-manifest.json"), manifest, { flag: "wx", mode: 0o600 });
  const exports = [
    { path: "pnpm-lock.yaml", bytes },
    { path: "candidate-manifest.json", bytes: manifest },
  ];
  for (const [index, file] of exports.entries()) {
    const encoded = file.bytes.toString("base64"), count = Math.ceil(encoded.length / 4096);
    console.log("HOST_LOCK_PUBLIC_FILE_BEGIN " + JSON.stringify({
      index, path: file.path, bytes: file.bytes.length, sha256: sha256(file.bytes), gitBlob: gitBlob(file.bytes), chunks: count,
    }));
    for (let part = 0; part < count; part++) {
      console.log("HOST_LOCK_PUBLIC_FILE_CHUNK " + index + " " + part + " " + encoded.slice(part * 4096, (part + 1) * 4096));
    }
    console.log("HOST_LOCK_PUBLIC_FILE_END " + index);
  }
}
async function execute(context: Context): Promise<void> {
  const original = await prerequisites(context);
  const updateArgs = [context.pnpm, "install", "--lockfile-only",
    "--config.frozen-lockfile=false", "--ignore-scripts", "--ignore-pnpmfile", "--engine-strict",
    "--config.strict-peer-dependencies=true", "--registry=https://registry.npmjs.org/", "--reporter=append-only"];
  await context.run("ordinary-host-lock-update", context.node26, updateArgs, context.source);
  const candidate = await readFile(join(context.source, "pnpm-lock.yaml"));
  await writeFile(join(context.evidence, "candidate-pnpm-lock.yaml"), candidate, { flag: "wx", mode: 0o600 });
  const diff = await git(context, "actual-host-delta", ["diff", "--binary", "--no-ext-diff", "--"], context.source);
  await writeFile(join(context.evidence, "candidate.patch"), diff, { flag: "wx", mode: 0o600 });
  exactGraphDelta(original.lock, candidate);
  assertOnlyLockChanged(original.source, await snapshot(context, "source-after-update", context.source), candidate);
  const installArgs = [context.pnpm, "install", "--frozen-lockfile", "--ignore-scripts", "--ignore-pnpmfile",
    "--engine-strict", "--strict-peer-dependencies", "--registry=https://registry.npmjs.org/", "--reporter=append-only"];
  await context.run("source-node26-frozen-install", context.node26, installArgs, context.source);
  await context.run("source-node26-eslint-compatibility", context.node26,
    [join(context.driver, "scripts", "diagnostics", "eslint-minimatch-compatibility.ts"), context.source], context.driver);
  assert.deepEqual(await readFile(join(context.source, "pnpm-lock.yaml")), candidate);
  assertOnlyLockChanged(original.source, await snapshot(context, "source-after-node26", context.source), candidate);
  assert.deepEqual(await snapshot(context, "compatibility-before-copy", context.compatibility), original.compatibility);
  await writeFile(join(context.compatibility, "pnpm-lock.yaml"), candidate);
  await context.run("source-node24-frozen-install", context.node24, installArgs, context.compatibility);
  await context.run("source-node24-eslint-compatibility", context.node24,
    [join(context.driver, "scripts", "diagnostics", "eslint-minimatch-compatibility.ts"), context.compatibility], context.driver);
  assert.deepEqual(await readFile(join(context.compatibility, "pnpm-lock.yaml")), candidate);
  assertOnlyLockChanged(original.compatibility,
    await snapshot(context, "compatibility-after-node24", context.compatibility), candidate);
  assertOnlyLockChanged(original.source, await snapshot(context, "source-final", context.source), candidate);
  await exportCandidate(context, candidate);
  await saveJson(join(context.evidence, "success.json"), {
    outcome: "passed", sourceRevision, sourceTree, lockDigest: sha256(candidate), lockBlob: gitBlob(candidate),
    removedCoordinates, overrideScope, incomingEdges: 1, strictFrozenInstalls: ["26.11.1", "24.21.0"],
    installedEslintCompatibility: { runtimes: ["26.11.1", "24.21.0"], matcherCases: 9, realLintDefectAndCorrection: true },
    ignoredScripts: true, ignoredPnpmHooks: true, compiler: "separate strict native TypeScript 7.0.2",
    managedTransition: "not-executed", combinedHostAndManagedRollback: "not-executed", nativeProductGates: "separate-required",
  });
}
async function main(): Promise<void> {
  const root = await realpath(text(process.env["HOST_LOCK_ROOT"]));
  const workspace = await realpath(text(process.env["GITHUB_WORKSPACE"]));
  const driver = await realpath(fileURLToPath(new URL("../..", import.meta.url)));
  const source = await realpath(join(workspace, "source"));
  const compatibility = await realpath(join(workspace, "compatibility"));
  for (const left of [root, driver, source, compatibility]) for (const right of [root, driver, source, compatibility]) {
    if (left !== right) assert.ok(!left.startsWith(right + sep));
  }
  assert.equal(new Set([root, driver, source, compatibility]).size, 4);
  const evidence = join(root, "evidence");
  await mkdir(evidence);
  for (const name of ["commands", "inventories", "inputs"]) await mkdir(join(evidence, name));
  const context: Context = {
    root, driver, source, compatibility, evidence,
    node24: await realpath(text(process.env["HOST_LOCK_NODE24"])),
    node26: await realpath(text(process.env["HOST_LOCK_NODE26"])),
    pnpm: await realpath(join(root, "pnpm-package", "package", "bin", "pnpm.mjs")),
    run: commandRunner(evidence),
  };
  await saveJson(join(evidence, "execution.json"), {
    github: Object.fromEntries(["GITHUB_REPOSITORY", "GITHUB_REPOSITORY_ID", "GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT",
      "GITHUB_SHA", "GITHUB_EVENT_NAME", "GITHUB_REF"].map((key) => [key, process.env[key]])),
    sourceRevision, sourceTree, root, driver, source, compatibility,
    node24: context.node24, node26: context.node26, pnpm: context.pnpm,
    resolutionSource: "https://github.com/pnpm/pnpm/tree/925c33d78009b81503058d1c1f5a8c2978175ed2/pnpm11/installing/commands",
  });
  try { await execute(context); }
  catch (error) {
    await saveJson(join(evidence, "failure.json"), { outcome: "failed", error: error instanceof Error ? error.stack : String(error) });
    const actual = await readFile(join(source, "pnpm-lock.yaml"));
    await writeFile(join(evidence, "failed-observed-pnpm-lock.yaml"), actual, { flag: "wx", mode: 0o600 });
    const diff = await git(context, "failed-observed-delta", ["diff", "--binary", "--no-ext-diff", "--"], source);
    await writeFile(join(evidence, "failed-observed.patch"), diff, { flag: "wx", mode: 0o600 });
    throw error;
  }
}
await main();
