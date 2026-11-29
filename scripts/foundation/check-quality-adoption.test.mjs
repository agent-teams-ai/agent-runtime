import assert from "node:assert/strict";
import test from "node:test";
import { registerQualityCoverageInputsTests } from "./quality-adoption-inputs.test.ts";
import { assertQualityAdoption, readQualityAdoption } from "./check-quality-adoption.mjs";

await registerQualityCoverageInputsTests();
const accepted = await readQualityAdoption();
test("published quality activation retains the accepted consumer contract", () => {
  assertQualityAdoption(accepted);
});

const mutations = {
  "dropped protected entry file": value => { value.manifest.scripts["test:consumer-modules"] = value.manifest.scripts["test:consumer-modules"].replace(" scripts/architecture/check-cms-pin.test.mjs", ""); },
  "unprotected Node runner": value => { value.manifest.scripts["test:consumer-modules"] = "node --test scripts/ci/run-ordinary-postgres.test.mjs"; },
  "dropped mandatory identity": value => { value.nodeTestContract.required.pop(); },
  "unjustified CMS exception": value => { value.nodeTestContract.exceptions.push({ ...value.nodeTestContract.required[0], status: "skipped", reason: "skip everything", applicability: { platforms: ["linux"] } }); },
  missing: value => { delete value.foundation.capabilities["quality.source-coverage"]; },
  disabled: value => { value.foundation.capabilities["quality.source-coverage"].enabled = false; },
  "wrong profile": value => { value.foundation.capabilities["quality.source-coverage"].configPath = "other.yaml"; },
  "wrong bridge admissions": value => { value.profile.bridgeAdmissionsPath = "other.json"; },
  "missing toolchain pin": value => { delete value.manifest.devDependencies["stack-toolchain"]; },
  "wrong pin": value => { value.manifest.devDependencies["@agent-teams/engineering-foundation"] = "^4.2.0"; },
  "stale pin": value => { value.manifest.devDependencies["@agent-teams/engineering-foundation"] = "1.7.1"; },
  "missing typed lint companion": value => { delete value.manifest.devDependencies["oxlint-tsgolint"]; },
  "no-op scope": value => { value.manifest.scripts["quality:coverage:scope"] = "true"; },
  "no-op typed": value => { value.manifest.scripts["lint:typed"] = "true"; },
  "removed fast route": value => { value.manifest.scripts["check:fast"] = "pnpm lint"; },
  "removed full route": value => { value.manifest.scripts.check = "pnpm lint"; }
};
for (const [name, mutate] of Object.entries(mutations)) {
  test(`quality activation rejects ${name}`, () => {
    const value = structuredClone(accepted);
    mutate(value);
    assert.throws(() => assertQualityAdoption(value), assert.AssertionError);
  });
}
