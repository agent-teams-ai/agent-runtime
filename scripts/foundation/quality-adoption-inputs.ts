import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parse } from "yaml";

export interface QualityCoverageInputs {
  readonly profile: unknown;
  readonly topology: unknown;
  readonly toolchain: unknown;
  readonly featureProfile: unknown;
  readonly sourceDigests: unknown;
}

const profilePath = "architecture/foundation/quality-source-coverage.yaml";
const featurePath = "architecture/feature-module-standard/candidate-profile.json";

function record(value: unknown): Record<string, unknown> {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function sequence(value: unknown): unknown[] {
  assert.ok(Array.isArray(value));
  return value;
}

function strings(value: unknown): string[] {
  return sequence(value).map(entry => {
    assert.ok(typeof entry === "string");
    return entry;
  });
}

const sortedUnique = (paths: readonly string[]): string[] => [...new Set(paths)].toSorted();
const digest = (bytes: string): string => createHash("sha256").update(bytes).digest("hex");

// Assert the existing accepted Runtime scope; this is not a reusable FMS adapter.
function assertQualityTopology(input: QualityCoverageInputs): void {
  const feature = record(input.featureProfile);
  const authority = record(feature.authority);
  const scope = record(feature.scope);
  const adoption = record(feature.adoption);
  assert.equal(feature.schemaVersion, 1);
  assert.equal(authority.id, "agent-teams.feature-module-standard");
  assert.equal(authority.version, "v1");
  const modules = sequence(scope.productionModules).map(record);
  const abstractModules = sequence(record(adoption.abstractLayout).modules).map(record);
  assert.deepEqual(input.topology, {
    schemaVersion: 1,
    censusRoots: sortedUnique([...strings(scope.workspaceContainers), ...strings(adoption.applicationRoots)]),
    packageRoots: sortedUnique([".", ...strings(modules.map(module => module.moduleRoot))]),
    sourceRoots: sortedUnique(strings(modules.map(module => module.sourceRoot))),
    testRoots: sortedUnique(strings(abstractModules.map(module => module.testRoot))),
    excludedRoots: strings(adoption.excludedRoots).toSorted(),
    toolingFiles: [],
    derivedFrom: input.sourceDigests
  });
}

function assertQualityToolchain(input: QualityCoverageInputs): void {
  const toolchain = record(input.toolchain);
  const topology = record(input.topology);
  const projects = strings(record(toolchain.typecheck).projects);
  assert.equal(toolchain.schemaVersion, 1);
  assert.equal(toolchain.profile, "typescript-node");
  assert.deepEqual(projects.toSorted(), [
    "experiments/interactive-provider-contract/tsconfig.json",
    "scripts/ci/tsconfig.json",
    ...strings(topology.packageRoots).filter(root => root !== ".").map(root => `${root}/tsconfig.json`)
  ].toSorted());
  assert.deepEqual(toolchain.lint, { config: ".oxlintrc.type-aware.json", paths: topology.sourceRoots });
  assert.deepEqual(toolchain.format, { paths: ["."] });
}

export function assertQualityCoverageInputs(input: QualityCoverageInputs): void {
  const profile = record(input.profile);
  assert.equal(profile.schemaVersion, 5);
  assert.equal(profile.budgetMs, 300000);
  assert.equal(Object.hasOwn(profile, "compilerProjects"), false);
  assert.equal(Object.hasOwn(profile, "featureProfilePath"), false);
  assert.equal(profile.topologyPath, "architecture/foundation/quality-source-topology.json");
  assert.equal(profile.toolchainConfigPath, "toolchain.config.json");
  assert.deepEqual(profile.nativeChecks, [
    { boundaryId: "adapter.agent-execution.host-custody", script: "quality:native" },
    { boundaryId: "production.filesystem-custody", script: "quality:native" }
  ]);
  assertQualityTopology(input);
  assertQualityToolchain(input);
}

export async function readQualityCoverageInputs(root: URL): Promise<QualityCoverageInputs> {
  const read = async (path: string): Promise<string> => readFile(new URL(path, root), "utf8");
  const [profileBytes, featureBytes, topologyBytes, toolchainBytes] = await Promise.all([
    read(profilePath),
    read(featurePath),
    read("architecture/foundation/quality-source-topology.json"),
    read("toolchain.config.json")
  ]);
  return {
    profile: parse(profileBytes),
    topology: JSON.parse(topologyBytes),
    toolchain: JSON.parse(toolchainBytes),
    featureProfile: JSON.parse(featureBytes),
    sourceDigests: [
      { path: featurePath, sha256: digest(featureBytes) },
      { path: profilePath, sha256: digest(profileBytes) }
    ]
  };
}
