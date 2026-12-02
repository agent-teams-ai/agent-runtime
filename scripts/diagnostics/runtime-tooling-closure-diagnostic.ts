import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

type Row = Record<string, unknown>;
type Closure = { roots: Row; packages: Row; snapshots: Row };
const row = (value: unknown): Row => {
  assert(value !== null && typeof value === "object" && !Array.isArray(value), "Expected object");
  return value as Row;
};
const text = (value: unknown): string => { assert.equal(typeof value, "string"); return value as string; };
const digest = (value: string | Uint8Array): string =>
  "sha256:" + createHash("sha256").update(value).digest("hex");
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value !== null && typeof value === "object")
    return "{" + Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => JSON.stringify(key) + ":" + canonical(item)).join(",") + "}";
  return JSON.stringify(value) ?? "undefined";
};
const selectedSource = "efd0c03e5eb5f9631c6de954e3553552ec897b3c";
const selectedTree = "9ef2d25115fc609184561f9791bbafdbc7a6c6ce";
const closureDigest = "sha256:9f6614c8e0402b400053af5cb46c422ff237962994b6bcadc58021367d2a806a";
const authority = "5a6f97e4caac1bf16ef6360298ed0047be10ece5";
const selectedNames = [
  "@agent-teams/docs-protocol",
  "@agent-teams/docs-protocol-agent-teams",
  "@agent-teams/engineering-foundation",
];
const source = realpathSync(text(process.argv[2]));
const evidence = realpathSync(text(process.argv[3]));
const corepack = realpathSync(text(process.argv[4]));
const scenarioRoot = join(dirname(evidence), "consumers");
mkdirSync(scenarioRoot);
assert.equal(process.argv.length, 5);
assert.equal(process.platform, "linux");
assert.equal(process.arch, "x64");
assert.equal(process.versions.node, "26.12.1");
assert.equal(process.env["GITHUB_REPOSITORY"], "agent-teams-ai/agent-runtime");
assert.equal(process.env["GITHUB_REPOSITORY_ID"], "1314129620");
assert.equal(process.env["GITHUB_EVENT_NAME"], "push");
assert.equal(process.env["GITHUB_REF"], "refs/heads/diagnostic/runtime-m2-tooling-closure-20261202");

const save = (name: string, value: unknown): void => {
  writeFileSync(join(evidence, name), JSON.stringify(value, null, 2) + "\n", { flag: "wx" });
};
const command = (label: string, executable: string, args: readonly string[], cwd: string, required = true) => {
  const result = spawnSync(executable, args, {
    cwd, encoding: "utf8", env: process.env, timeout: 300_000, maxBuffer: 32 * 1024 * 1024,
  });
  writeFileSync(join(evidence, label + ".stdout.log"), result.stdout ?? "", { flag: "wx" });
  writeFileSync(join(evidence, label + ".stderr.log"), result.stderr ?? "", { flag: "wx" });
  save(label + ".command.json", {
    executable, args, cwd, status: result.status, signal: result.signal,
    error: result.error?.message ?? null,
  });
  if (result.error !== undefined || result.signal !== null || result.status !== 0) {
    const tail = (output: string | null): string =>
      Buffer.from(output ?? "", "utf8").subarray(-8192).toString("utf8");
    console.error("RUNTIME_M2_COMMAND_FAILURE_V1 " + JSON.stringify({
      label, status: result.status, signal: result.signal, error: result.error?.message ?? null,
      stdoutTail: tail(result.stdout), stderrTail: tail(result.stderr), maximumBytesPerStream: 8192,
    }));
  }
  if (required) {
    assert.equal(result.error, undefined, label);
    assert.equal(result.signal, null, label);
    assert.equal(result.status, 0, label + ": " + (result.stderr ?? "").slice(-4000));
  }
  return result;
};
const git = (label: string, root: string, args: string[]) =>
  command(label, "git", ["-C", root, ...args], root).stdout.trim();

assert.equal(git("baseline-head", source, ["rev-parse", "HEAD"]), selectedSource);
assert.equal(git("baseline-tree", source, ["rev-parse", "HEAD^{tree}"]), selectedTree);
assert.equal(git("baseline-clean", source, ["status", "--porcelain"]), "");
assert.equal(digest(readFileSync(join(source, "pnpm-lock.yaml"))),
  "sha256:012a4cde68c959a7cf9101b762f0d126f9d47c8ebe0ed0835f125c1a36607770");
const require = createRequire(join(source, "package.json"));
const parseYaml = (require("yaml") as { parse: (input: string) => unknown }).parse;
const readLock = (root: string): Row => row(parseYaml(readFileSync(join(root, "pnpm-lock.yaml"), "utf8")));
const readJson = (path: string): Row => row(JSON.parse(readFileSync(path, "utf8")) as unknown);
const baselineManifest = readJson(join(source, "package.json"));
assert.equal(baselineManifest["packageManager"], "pnpm@11.20.0");
assert.equal(row(baselineManifest["devDependencies"])["@agent-teams/engineering-foundation"], "4.2.0");
assert.equal(readJson(require.resolve("typescript/package.json"))["version"], "7.0.2");

function managedClosure(lock: Row): Closure {
  const snapshots = row(lock["snapshots"]), packages = row(lock["packages"]);
  const importer = row(row(lock["importers"])["."]);
  const roots: Row = {}, selectedSnapshots: Row = {}, selectedPackages: Row = {};
  const pending: string[] = [];
  for (const name of selectedNames) {
    const entry = row(row(importer["devDependencies"])[name]);
    const key = name + "@" + text(entry["version"]);
    roots[name] = { specifier: entry["specifier"], snapshot: key };
    pending.push(key);
  }
  while (pending.length > 0) {
    const key = pending.pop()!;
    if (Object.hasOwn(selectedSnapshots, key)) continue;
    const snapshot = row(snapshots[key]);
    selectedSnapshots[key] = snapshot;
    const physicalKey = key.split("(")[0]!;
    selectedPackages[physicalKey] = row(packages[physicalKey]);
    for (const kind of ["dependencies", "optionalDependencies"]) {
      if (snapshot[kind] === undefined) continue;
      for (const [name, resolution] of Object.entries(row(snapshot[kind]))) {
        const ref = text(resolution);
        assert(!/^(?:link|file|workspace|npm):/u.test(ref), "Unexpected managed resolution: " + ref);
        pending.push(name + "@" + ref);
      }
    }
  }
  return { roots, packages: selectedPackages, snapshots: selectedSnapshots };
}
function differences(before: Closure, after: Closure): Row[] {
  const changes: Row[] = [];
  for (const section of ["roots", "packages", "snapshots"] as const) {
    const keys = [...new Set([...Object.keys(before[section]), ...Object.keys(after[section])])].sort();
    for (const key of keys) {
      if (canonical(before[section][key]) === canonical(after[section][key])) continue;
      changes.push({ section, key, before: before[section][key] ?? null, after: after[section][key] ?? null });
    }
  }
  return changes;
}
function check(root: string, label: string, required: boolean): Row {
  const result = command(label, process.execPath,
    [join(root, "node_modules/@agent-teams/docs-protocol-agent-teams/dist/cli.js"),
      "check", "--consumer", root, "--json"], root, false);
  let response: unknown = null;
  try { response = JSON.parse(result.stdout); } catch { /* Preserve raw output and failure. */ }
  const observation = {
    status: result.status, signal: result.signal, error: result.error?.message ?? null, response,
  };
  save(label + ".result.json", observation);
  assert.equal(result.error, undefined, label + " failed to execute");
  assert.equal(result.signal, null, label + " received a signal");
  assert.equal(row(response)["schemaVersion"], 1, label + " did not return the public report");
  assert.equal(typeof row(response)["outcome"], "string");
  assert(Array.isArray(row(response)["issues"]));
  if (required) {
    assert.equal(result.error, undefined, label);
    assert.equal(result.signal, null, label);
    assert.equal(result.status, 0, label + ": " + result.stdout + result.stderr);
    assert.equal(row(response)["outcome"], "current");
    assert.deepEqual(row(response)["issues"], []);
  }
  return observation;
}
const baselineCheck = check(source, "baseline-public-check", true);
const baselineClosure = managedClosure(readLock(source));
const url = "https://raw.githubusercontent.com/agent-teams-ai/.github/" + authority
  + "/governance/docs-runtime-closures/sha256-" + closureDigest.slice(7) + ".json";
const response = await fetch(url, { signal: AbortSignal.timeout(60_000), redirect: "error" });
assert.equal(response.status, 200);
const expectedBytes = new Uint8Array(await response.arrayBuffer());
assert(expectedBytes.length < 1_048_576);
assert.equal(digest(expectedBytes), closureDigest);
writeFileSync(join(evidence, "frozen-expected-cohort.json"), expectedBytes, { flag: "wx" });
const expected = row(JSON.parse(new TextDecoder().decode(expectedBytes)) as unknown);
assert.equal(expected["domain"], "agent-teams.docs-runtime-closure/v2");
const expectedClosure = managedClosure(row(expected["pnpmLock"]));
save("baseline-vs-expected.json", differences(expectedClosure, baselineClosure));
save("baseline-closure.json", baselineClosure);
const scenarios = [
  { name: "fms", packages: ["@agent-teams/feature-module-standard@0.4.7"] },
  { name: "stack", packages: ["stack-toolchain@0.4.0"] },
] as const;
const observations: Row[] = [];
for (const scenario of scenarios) {
  const root = join(scenarioRoot, scenario.name);
  assert.equal(existsSync(root), false);
  command(scenario.name + "-worktree", "git", ["-C", source, "worktree", "add", "--detach", root, selectedSource], source);
  assert.equal(git(scenario.name + "-source", root, ["rev-parse", "HEAD^{tree}"]), selectedTree);
  const add = command(scenario.name + "-add", process.execPath,
    [corepack, "pnpm@11.20.0", "--dir", root, "add", "--workspace-root", "--save-dev", "--save-exact",
      "--ignore-scripts", "--ignore-pnpmfile", "--engine-strict", "--strict-peer-dependencies",
      ...scenario.packages], root, false);
  writeFileSync(join(evidence, scenario.name + "-package.json"), readFileSync(join(root, "package.json")), { flag: "wx" });
  writeFileSync(join(evidence, scenario.name + "-pnpm-lock.yaml"), readFileSync(join(root, "pnpm-lock.yaml")), { flag: "wx" });
  writeFileSync(join(evidence, scenario.name + "-pnpm-workspace.yaml"), readFileSync(join(root, "pnpm-workspace.yaml")), { flag: "wx" });
  const changed = git(scenario.name + "-changed", root, ["diff", "--name-only", "--no-renames", "HEAD"]);
  const changedPaths = changed === "" ? [] : changed.split("\n");
  assert(changedPaths.every(path => ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"].includes(path)),
    "Unexpected tracked mutation: " + changed);
  const currentManifest = readJson(join(root, "package.json"));
  for (const name of selectedNames)
    assert.equal(row(currentManifest["devDependencies"])[name], row(baselineManifest["devDependencies"])[name]);
  const afterClosure = managedClosure(readLock(root));
  const delta = differences(baselineClosure, afterClosure);
  save(scenario.name + "-managed-delta.json", delta);
  for (const change of delta)
    console.log("RUNTIME_M2_MANAGED_DELTA_V1 " + JSON.stringify({ scenario: scenario.name, ...change }));
  save(scenario.name + "-expected-delta.json", differences(expectedClosure, afterClosure));
  const completedInstall = add.error === undefined && add.signal === null && add.status === 0;
  const publicCheck = completedInstall ? check(root, scenario.name + "-public-check", false) : null;
  const installedPackages: Row[] = [];
  if (completedInstall) {
    const installedRequire = createRequire(join(root, "package.json"));
    for (const coordinate of scenario.packages) {
      const split = coordinate.lastIndexOf("@");
      const name = coordinate.slice(0, split), version = coordinate.slice(split + 1);
      const manifestPath = installedRequire.resolve(name + "/package.json");
      const installed = readJson(manifestPath);
      assert.equal(installed["name"], name);
      assert.equal(installed["version"], version);
      const packageRequire = createRequire(manifestPath);
      const peerFoundationPath = name === "@agent-teams/feature-module-standard"
        ? packageRequire.resolve("@agent-teams/engineering-foundation/package.json") : null;
      installedPackages.push({
        name, version, manifestPath, manifestDigest: digest(readFileSync(manifestPath)),
        peerDependencies: installed["peerDependencies"] ?? null,
        resolvedFoundation: peerFoundationPath === null ? null : {
          path: peerFoundationPath, version: readJson(peerFoundationPath)["version"],
          manifestDigest: digest(readFileSync(peerFoundationPath)),
        },
      });
    }
  }
  const observation = {
    scenario: scenario.name, selectedPackages: scenario.packages,
    installation: { status: add.status, signal: add.signal, error: add.error?.message ?? null },
    changedPaths, managedChanges: delta.length, publicCheck, installedPackages,
    managedDelta: delta, acceptanceClaim: false,
  };
  observations.push(observation);
  save(scenario.name + "-observation.json", observation);
  console.log("RUNTIME_M2_CLOSURE_OBSERVATION_V1 " + JSON.stringify({
    scenario: scenario.name, selectedPackages: scenario.packages, installation: observation.installation,
    changedPaths, managedChanges: delta.map(item => ({ section: item["section"], key: item["key"] })),
    publicCheck, installedPackages, acceptanceClaim: false,
  }));
}
assert.equal(git("baseline-final-clean", source, ["status", "--porcelain"]), "");
assert.equal(digest(readFileSync(join(source, "pnpm-lock.yaml"))),
  "sha256:012a4cde68c959a7cf9101b762f0d126f9d47c8ebe0ed0835f125c1a36607770");
const report = {
  schemaVersion: 1, kind: "runtime-m2-tooling-closure-diagnostic",
  source: selectedSource, tree: selectedTree, authority, closureDigest, baselineCheck,
  packageSelection: {
    fms: { version: "0.4.7", releaseCommit: "9d4707635b313dac9806b5fb195f048893c6ee5a" },
    stack: { version: "0.4.0", releaseCommit: "1b753d04847c1021dd5a485383c4df0714b27be7" },
    previousUnpublishedM2ChoiceRecovered: false,
  },
  observations, lifecycleScriptsExecuted: false, physicalEvidenceIsResumeAuthority: false,
  acceptedSourceQualification: false, finalNativeGraphQualified: false,
};
save("summary.json", report);
assert(observations.every(item => row(item["installation"])["status"] === 0
  && row(item["installation"])["signal"] === null), "An installation failed; retained as diagnostic failure");
