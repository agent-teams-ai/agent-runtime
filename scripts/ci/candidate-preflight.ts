import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile, realpath, writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {isAbsolute, join, relative, resolve} from "node:path";

interface Coordinate {
  readonly name: string;
  readonly version: string;
  readonly path: string;
  readonly sha256: string;
  readonly via: string;
}

function meetsCompilerFloor(version: string): boolean {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return match !== null && (Number(match[1]) > 7 ||
    (Number(match[1]) === 7 && (Number(match[2]) > 0 || Number(match[3]) >= 2)));
}

async function coordinate(path: string, name: string, via: string, installation: string): Promise<Coordinate> {
  const physical = await realpath(path);
  const within = relative(installation, physical);
  assert.ok(within !== ".." && !within.startsWith("../") && !isAbsolute(within),
    "Compiler metadata must belong to this consumer installation");
  const bytes = await readFile(physical);
  const manifest: unknown = JSON.parse(bytes.toString("utf8"));
  assert.ok(typeof manifest === "object" && manifest !== null && !Array.isArray(manifest));
  assert.ok("name" in manifest && manifest.name === name, "Installed package name differs from the selected binding");
  assert.ok("version" in manifest && typeof manifest.version === "string");
  return {name, version: manifest.version, path: physical, via,
    sha256: createHash("sha256").update(bytes).digest("hex")};
}

// This is the exact current Runtime dependency closure, not a generic inventory
// of every compiler that a future Foundation release might initialize.
// The owning managed migration must review and replace these bindings together.
async function inspectedCurrentClosure(installation: string, observed: Coordinate[]): Promise<readonly Coordinate[]> {
  const root = createRequire(resolve("package.json"));
  const rootCompiler = await coordinate(root.resolve("typescript/package.json"), "typescript", "consumer", installation);
  observed.push(rootCompiler);
  assert.equal(rootCompiler.version, "7.0.2", "Unreviewed root compiler binding");

  const foundation = await coordinate(root.resolve("@agent-teams/engineering-foundation/package.json"),
    "@agent-teams/engineering-foundation", "consumer", installation);
  observed.push(foundation);
  assert.equal(foundation.version, "1.7.2", "A Foundation successor requires its actual reviewed compiler closure");

  const foundationResolution = createRequire(foundation.path);
  const extractor = await coordinate(foundationResolution.resolve("@microsoft/api-extractor/package.json"),
    "@microsoft/api-extractor", foundation.name, installation);
  observed.push(extractor);
  assert.equal(extractor.version, "7.58.12", "Unreviewed Foundation API Extractor binding");

  const extractorResolution = createRequire(extractor.path);
  const embeddedCompiler = await coordinate(extractorResolution.resolve("typescript/package.json"),
    "typescript", extractor.name, installation);
  observed.push(embeddedCompiler);
  assert.equal(embeddedCompiler.version, "5.9.3", "Unreviewed API Extractor compiler binding");
  return [rootCompiler, embeddedCompiler];
}

const evidence = process.env.CANDIDATE_EVIDENCE;
const source = process.env.EXPECTED_REVISION;
assert.ok(evidence && isAbsolute(evidence), "An absolute job-owned evidence directory is required");
assert.ok(source && /^[a-f0-9]{40}$/.test(source), "An exact candidate commit is required");
assert.equal(process.argv.length, 2, "The compiler inspection accepts no alternate inputs");

const observed: Coordinate[] = [];
let admitted = false;
let failure: unknown;
try {
  const installation = await realpath(resolve("node_modules"));
  const compilers = await inspectedCurrentClosure(installation, observed);
  assert.ok(compilers.every(compiler => meetsCompilerFloor(compiler.version)),
    "Current Runtime Foundation compiler closure includes a compiler below stable TypeScript 7.0.2");
  admitted = true;
} catch (error) {
  failure = error;
}
await writeFile(join(evidence, "embedded-compilers.json"), JSON.stringify({
  source, admitted, observation: "Read-only package metadata; no compiler or Foundation module initialized",
  closure: "Runtime Foundation 1.7.2 / API Extractor 7.58.12",
  observed, failure: failure instanceof Error ? failure.message : null,
}, null, 2) + "\n");
if (!admitted) {throw failure;}
