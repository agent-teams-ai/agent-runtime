import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";

type JsonObject = Record<string, unknown>;
export interface NativePublicApiFixture {
  readonly root: string;
  readonly packageRoot: string;
  bootstrap(): Promise<void>;
  check(expected?: "passed" | "forgotten-export"): Promise<void>;
  inventory(): Promise<readonly { readonly path: string; readonly digest: string }[]>;
  dispose(): Promise<void>;
}
const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const parse = (bytes: Uint8Array): unknown => JSON.parse(Buffer.from(bytes).toString("utf8")) as unknown;
const json = (value: unknown): Buffer => Buffer.from(JSON.stringify(value, null, 2) + "\n");
const object = (value: unknown): JsonObject => {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as JsonObject;
};
const readObject = async (path: string): Promise<JsonObject> => object(parse(await readFile(path)));
const digest = (bytes: Uint8Array): string => "sha256:" + createHash("sha256").update(bytes).digest("hex");

async function readNativeTools() {
  const rootManifest = await readObject(join(repositoryRoot, "package.json"));
  const declared = object(rootManifest["devDependencies"])["@agent-teams/engineering-foundation"];
  assert.equal(typeof declared, "string");
  assert.match(declared as string, /^\d+\.\d+\.\d+$/u, "Foundation must retain its exact registry pin.");
  const requireRoot = createRequire(join(repositoryRoot, "package.json"));
  const manifestPath = requireRoot.resolve("@agent-teams/engineering-foundation/package.json");
  const manifest = await readObject(manifestPath);
  assert.equal(manifest["name"], "@agent-teams/engineering-foundation");
  assert.equal(manifest["version"], declared);
  const requireFoundation = createRequire(manifestPath);
  // Inspect metadata before starting the CLI: the historical Foundation/TS5 oracle must never execute.
  const compilerPath = requireFoundation.resolve("typescript/package.json");
  const compiler = await readObject(compilerPath);
  assert.equal(compiler["name"], "typescript");
  assert.equal(compiler["version"], "7.0.2", "Native API extraction requires the adopted TS7 compiler.");
  const nativeName = "@typescript/typescript-" + process.platform + "-" + process.arch;
  assert.equal(object(compiler["optionalDependencies"])[nativeName], "7.0.2");
  const native = await readObject(createRequire(compilerPath).resolve(nativeName + "/package.json"));
  assert.equal(native["name"], nativeName);
  assert.equal(native["version"], "7.0.2");
  assert.equal(object(manifest["bin"])["agent-teams-foundation"], "./dist/cli.js");
  const ajv = new Ajv2020({ strict: true, allErrors: true });
  const schema = async (name: string): Promise<JsonObject> => readObject(requireRoot.resolve(
    "@agent-teams/engineering-foundation/schemas/" + name + "/v1.schema.json",
  ));
  return {
    cli: join(dirname(manifestPath), "dist/cli.js"),
    version: declared as string,
    validateReport: ajv.compile(await schema("foundation-check-report")),
    validateBaseline: ajv.compile(await schema("package-public-api-baseline")),
    validatePolicy: ajv.compile(await schema("package-public-api-compatibility")),
  };
}
type NativeTools = Awaited<ReturnType<typeof readNativeTools>>;

async function packageFiles(root: string): Promise<Map<string, Buffer>> {
  const files = new Map<string, Buffer>();
  async function visit(directory: string): Promise<void> {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === ".git") { continue; }
      const path = join(directory, entry.name);
      const local = relative(root, path).split("\\").join("/");
      if (entry.isDirectory()) { await visit(path); }
      else if (entry.isFile() && (local.startsWith("dist/") || entry.name === "package.json"
        || /\.d\.(?:ts|mts|cts)(?:\.map)?$/u.test(entry.name)
        || (local.startsWith("src/") && /\.(?:ts|mts|cts)$/u.test(entry.name)))) {
        files.set(local, await readFile(path));
      }
    }
  }
  await visit(root);
  return files;
}
async function dependencyManifest(name: string, root: string): Promise<string> {
  const search = createRequire(join(root, "package.json")).resolve.paths(name);
  assert.ok(search, "Dependency must use the installed package search path: " + name);
  for (const directory of search) {
    let path: string;
    try {
      path = await realpath(join(directory, name, "package.json"));
    } catch (error) {
      if (error instanceof Error && "code" in error && (error.code === "ENOENT" || error.code === "ENOTDIR")) { continue; }
      throw error;
    }
    // Reading installed metadata does not require a CJS export from an ESM-only package.
    assert.equal((await readObject(path))["name"], name, "Installed dependency identity mismatch: " + name);
    return path;
  }
  assert.fail("Missing dependency manifest: " + name);
}
async function dependencyFiles(packageRoot: string): Promise<Map<string, Buffer>> {
  const files = new Map<string, Buffer>();
  const visited = new Map<string, string>();
  async function add(name: string, root: string): Promise<void> {
    const canonical = await realpath(root);
    if (visited.has(name)) {
      assert.equal(visited.get(name), canonical, "Ambiguous dependency declaration identity: " + name);
      return;
    }
    visited.set(name, canonical);
    const manifest = await readObject(join(canonical, "package.json"));
    assert.equal(manifest["name"], name);
    for (const [path, bytes] of await packageFiles(canonical)) { files.set("node_modules/" + name + "/" + path, bytes); }
    for (const dependency of Object.keys(object(manifest["dependencies"] ?? {}))) {
      await add(dependency, dirname(await dependencyManifest(dependency, canonical)));
    }
  }
  await add("@types/node", join(repositoryRoot, "node_modules/@types/node"));
  const manifest = await readObject(join(packageRoot, "package.json"));
  for (const name of Object.keys(object(manifest["dependencies"] ?? {}))) {
    await add(name, dirname(await dependencyManifest(name, packageRoot)));
  }
  return files;
}
function assertDeclarationMaps(files: ReadonlyMap<string, Buffer>): void {
  for (const [path, bytes] of files) {
    if (!path.startsWith("dist/") || !/\.d\.(?:ts|mts|cts)\.map$/u.test(path)) { continue; }
    const map = object(parse(bytes));
    const sources = map["sources"];
    const sourceRoot = map["sourceRoot"] ?? "";
    assert.equal(typeof sourceRoot, "string");
    assert.ok(Array.isArray(sources) && sources.length > 0);
    for (const source of sources as unknown[]) {
      assert.equal(typeof source, "string");
      const target = posix.normalize(posix.join(posix.dirname(path), sourceRoot as string, source as string));
      assert.ok(files.has(target), "Declaration-map source is missing: " + path + " -> " + target);
    }
  }
}
async function copiedPackage(packageRoot: string): Promise<Map<string, Buffer>> {
  const files = await packageFiles(packageRoot);
  assertDeclarationMaps(files);
  for (const [path, bytes] of await dependencyFiles(packageRoot)) { files.set(path, bytes); }
  files.set("tsconfig.oracle.json", json({
    compilerOptions: {
      target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", strict: true,
      skipLibCheck: false, lib: ["ES2024", "DOM"], types: ["node"],
    },
    files: [...files.keys()].filter(path => path.startsWith("dist/") && path.endsWith(".d.ts")).toSorted(),
  }));
  return files;
}
function policyInputs(name: string, localName: string, prefix: string): Map<string, Buffer> {
  const policy = {
    schemaVersion: 1, acceptedDecisionBaselinePath: "architecture/decisions/accepted-decisions.json", changesetDirectory: ".changeset",
    packages: [{
      packageName: name, packageRoot: prefix, manifestPath: prefix + "/package.json",
      tsconfigPath: prefix + "/tsconfig.oracle.json", releasedBaselinePath: "architecture/public-api/" + localName + ".json",
      entrypoints: [
        { exportPath: ".", declarationEntryPoint: prefix + "/dist/index.d.ts" },
        { exportPath: "./composition", declarationEntryPoint: prefix + "/dist/composition.d.ts" },
      ],
      nonTypeExports: [], approvedBreakingChanges: [],
    }],
  };
  return new Map([
    ["policy.yaml", json(policy)],
    ["foundation.config.yaml", json({ schemaVersion: 1, project: { id: "runtime-native-api-test-fixture" },
      capabilities: { "package.public-api-compatibility": { configPath: "policy.yaml" } } })],
    ["architecture/decisions/accepted-decisions.json", json({ schemaVersion: 1, algorithm: "sha256", decisions: [] })],
    [".changeset/synthetic-oracle-bootstrap.md", Buffer.from("---\n\"" + name + "\": minor\n---\n\nSynthetic oracle fixture only; not product release history.\n")],
  ]);
}
async function writeInputs(root: string, files: ReadonlyMap<string, Buffer>): Promise<void> {
  for (const [path, bytes] of files) {
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: "wx" });
  }
  await mkdir(join(root, "architecture/public-api"), { recursive: true });
}
async function inventory(root: string): Promise<readonly { readonly path: string; readonly digest: string }[]> {
  const files: { path: string; digest: string }[] = [];
  async function visit(directory: string): Promise<void> {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) { await visit(path); }
      else {
        assert.ok(entry.isFile(), "Native oracle fixture must contain only regular files: " + path);
        files.push({ path: relative(root, path).split("\\").join("/"), digest: digest(await readFile(path)) });
      }
    }
  }
  await visit(root);
  return files.toSorted((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}
function invoke(tools: NativeTools, root: string, command: readonly string[], status: number): unknown {
  const result = spawnSync(process.execPath, [tools.cli, ...command, "--consumer", root, "--json"], {
    encoding: "utf8", timeout: 180_000, maxBuffer: 64 * 1024 * 1024, cwd: repositoryRoot,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, status, result.stdout + result.stderr);
  assert.equal(result.stderr, "");
  return JSON.parse(result.stdout) as unknown;
}
async function bootstrap(tools: NativeTools, root: string, name: string, localName: string): Promise<void> {
  const before = await inventory(root);
  const result = object(invoke(tools, root, ["public-api-promote-release"], 0));
  assert.deepEqual(Object.keys(result), ["promoted"]);
  const promoted = result["promoted"];
  assert.ok(Array.isArray(promoted));
  assert.equal(promoted.length, 1);
  const path = "architecture/public-api/" + localName + ".json";
  const bytes = await readFile(join(root, path));
  const baseline = object(parse(bytes));
  assert.ok(tools.validateBaseline(baseline), JSON.stringify(tools.validateBaseline.errors));
  assert.equal(baseline["packageName"], name);
  assert.equal(baseline["packageVersion"], "0.0.0");
  assert.equal(baseline["extractorVersion"], "typescript-native/7.0.2");
  const entrypoints = baseline["entrypoints"] as readonly { readonly exportPath: string; readonly items: readonly unknown[] }[];
  assert.deepEqual(entrypoints.map(entry => entry.exportPath), [".", "./composition"]);
  assert.ok(entrypoints.every(entry => entry.items.length > 0));
  assert.deepEqual(promoted[0], baseline);
  const after = await inventory(root);
  assert.deepEqual(after.filter(file => file.path !== path), before);
  assert.deepEqual(after.filter(file => file.path === path), [{ path, digest: digest(bytes) }]);
}
async function check(tools: NativeTools, root: string, expected: "passed" | "forgotten-export"): Promise<void> {
  const before = await inventory(root);
  const failed = expected === "forgotten-export";
  const parsed = invoke(tools, root, ["check", "package.public-api-compatibility"], failed ? 2 : 0);
  assert.ok(tools.validateReport(parsed), JSON.stringify(tools.validateReport.errors));
  const outcome = failed ? "invalid-input" : "passed";
  const summary = { errors: 0, warnings: 0, infos: 0 };
  const problem = {
    code: "PUBLIC_API_EXTRACTION_FAILED", message: "Native API extraction failed with message(s): ae-forgotten-export.",
    phase: "public-api-extraction", retryable: false,
  };
  assert.deepEqual(parsed, {
    reportSchemaVersion: 1, foundationVersion: tools.version, coverage: "selected", outcome, summary,
    capabilities: [{ capabilityId: "package.public-api-compatibility", capabilityConfigSchemaVersion: 1,
      outcome, summary, diagnostics: [], ...(failed ? { problem } : {}) }],
  });
  assert.deepEqual(await inventory(root), before, "Native check mutated fixture input or baseline bytes.");
}

/** Copies actual declarations and their inputs; all newly promoted baselines remain disposable. */
export async function createNativePublicApiFixture(packageRoot: string): Promise<NativePublicApiFixture> {
  const tools = await readNativeTools();
  const manifest = await readObject(join(packageRoot, "package.json"));
  const name = manifest["name"];
  assert.ok(name === "@agent-teams/provider-access" || name === "@agent-teams/runtime-security");
  assert.equal(manifest["version"], "0.0.0");
  assert.deepEqual(Object.keys(object(manifest["exports"])).toSorted(), [".", "./composition"]);
  const localName = name.slice(name.lastIndexOf("/") + 1);
  const prefix = "packages/" + localName;
  const files = new Map([...(await copiedPackage(packageRoot))].map(([path, bytes]) => [prefix + "/" + path, bytes]));
  for (const [path, bytes] of policyInputs(name, localName, prefix)) { files.set(path, bytes); }
  assert.ok(tools.validatePolicy(parse(files.get("policy.yaml")!)), JSON.stringify(tools.validatePolicy.errors));
  const root = await mkdtemp(join(tmpdir(), "runtime-native-api-"));
  try { await writeInputs(root, files); }
  catch (error) { await rm(root, { recursive: true, force: true }); throw error; }
  return {
    root, packageRoot: join(root, prefix),
    bootstrap: () => bootstrap(tools, root, name, localName),
    check: (expected = "passed") => check(tools, root, expected),
    inventory: () => inventory(root),
    dispose: () => rm(root, { recursive: true, force: true }),
  };
}
