import assert from "node:assert/strict";
import test from "node:test";
import {
  assertQualityCoverageInputs,
  readQualityCoverageInputs,
  type QualityCoverageInputs
} from "./quality-adoption-inputs.ts";

function record(value: unknown): Record<string, unknown> {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function items(value: unknown): unknown[] {
  assert.ok(Array.isArray(value));
  return value;
}

const mutations: Record<string, (value: QualityCoverageInputs) => void> = {
  "stale coverage schema": value => { record(value.profile).schemaVersion = 1; },
  "changed execution budget": value => { record(value.profile).budgetMs = 300001; },
  "wrong topology authority": value => { record(value.profile).topologyPath = "other.json"; },
  "wrong project authority": value => { record(value.profile).toolchainConfigPath = "other.json"; },
  "duplicate project authority": value => { record(value.profile).compilerProjects = ["tsconfig.json"]; },
  "retained old feature authority": value => { record(value.profile).featureProfilePath = "other.json"; },
  "dropped production root": value => { items(record(value.topology).sourceRoots).pop(); },
  "dropped package": value => { items(record(value.topology).packageRoots).pop(); },
  "narrowed census": value => { items(record(value.topology).censusRoots).pop(); },
  "dropped test scope": value => { items(record(value.topology).testRoots).pop(); },
  "expanded exclusion": value => { items(record(value.topology).excludedRoots).push("packages"); },
  "unreviewed topology field": value => { record(value.topology).extra = true; },
  "stale feature bytes": value => { record(items(value.sourceDigests)[0]).sha256 = "0".repeat(64); },
  "stale quality bytes": value => { record(items(value.sourceDigests)[1]).sha256 = "0".repeat(64); },
  "dropped compiler project": value => { items(record(record(value.toolchain).typecheck).projects).pop(); },
  "duplicated compiler project": value => {
    const projects = items(record(record(value.toolchain).typecheck).projects);
    projects.push(projects[0]);
  },
  "wrong lint configuration": value => { record(record(value.toolchain).lint).config = "other.json"; },
  "dropped lint source": value => { items(record(record(value.toolchain).lint).paths).pop(); },
  "changed format scope": value => { items(record(record(value.toolchain).format).paths).push("packages"); },
  "dropped native mapping": value => { items(record(value.profile).nativeChecks).pop(); },
  "malformed feature module": value => { items(record(record(value.featureProfile).scope).productionModules)[0] = null; }
};

export async function registerQualityCoverageInputsTests(): Promise<void> {
  const accepted = await readQualityCoverageInputs(new URL("../../", import.meta.url));
  test("quality v5 retains the real source bindings, topology and eight compiler projects", () => {
    assertQualityCoverageInputs(accepted);
  });
  for (const [name, mutate] of Object.entries(mutations)) {
    test(`quality v5 rejects ${name}`, () => {
      const value = structuredClone(accepted);
      mutate(value);
      assert.throws(() => assertQualityCoverageInputs(value), assert.AssertionError);
    });
  }
}
