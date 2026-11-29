import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import * as publicApi from "../../dist/index.js";
import * as compositionApi from "../../dist/composition.js";

const compositionRuntimeExports = [
  "canonicalEgressValue",
  "captureCurrentEgressResolve",
  "containedTurnEgressProviderBindingDigest",
  "createContainedTurnDispatchAuthorityFeature",
  "createContainedTurnEgressGateway",
  "createCurrentEgressOwner",
  "createDispatchAcceptanceFeature",
  "createInMemoryDispatchConsumptionRepository",
  "createNodeEd25519EgressSigner",
  "createNodeEd25519ProviderProcessEgressAuthorizationV2Candidate",
  "createNodeHmacEgressDecisionSeal",
  "createNodePathCanonicalizer",
  "createNodeSha256DispatchDigest",
  "createNodeSha256EgressDigest",
  "createOrdinarySecurityOwner",
  "createPostgresDispatchAcceptanceStore",
  "createPostgresDispatchConsumptionRepository",
  "createProviderProcessEgressAuthorizationFeature",
  "createSetupInspectionAuthorizationFeature",
  "currentEgressDigest",
  "snapshotDispatchAuthorityHead",
] as const;

const supportedCompositionTypes = [
  "DispatchConsumptionRepository",
  "DispatchPgPool",
  "EgressDispatchPortObservation",
  "PostgresDispatchAuthoritySnapshot",
  "PostgresDispatchConsumptionRepository",
  "RequestFinalEgressAuthorizationOutcomeV2",
  "StablePathCustodyOpener",
] as const;

const privateCompositionTypes = [
  "ConsumeFact",
  "DispatchPgTransaction",
  "HeadChange",
  "OperationKey",
  "SettlementFact",
] as const;

const packageRoot = fileURLToPath(new URL("../../", import.meta.url));
const repositoryRoot = fileURLToPath(new URL("../../../../../", import.meta.url));

type FileInventory = readonly { readonly path: string; readonly digest: string }[];
interface NativePublicApiFixture {
  readonly packageRoot: string;
  bootstrap(): Promise<void>;
  check(expected?: "passed" | "forgotten-export"): Promise<void>;
  inventory(): Promise<FileInventory>;
  dispose(): Promise<void>;
}
async function createFixture(context: TestContext): Promise<NativePublicApiFixture> {
  const { createNativePublicApiFixture } = await import(pathToFileURL(join(
    repositoryRoot, "scripts/architecture/public-api-oracle-test-support.ts",
  )).href) as {
    createNativePublicApiFixture(root: string): Promise<NativePublicApiFixture>;
  };
  const fixture = await createNativePublicApiFixture(packageRoot);
  context.after(() => fixture.dispose());
  return fixture;
}
const privateDeclaration = "dist/features/contained-turn-dispatch-authority/adapters/outbound/postgres/dispatch-consumption-repository.d.ts";
function operationKeyMutation(declaration: string): string {
  const importNeedle = 'import type { DispatchPgDeadlines, DispatchPgPool } from "./transaction.js";';
  const signatureNeedle = "readAuthority(key: DispatchPublicationKey)";
  assert.equal(declaration.split(importNeedle).length - 1, 1);
  assert.equal(declaration.split(signatureNeedle).length - 1, 1);
  const mutant = declaration
    .replace(importNeedle, 'import type { OperationKey } from "./records.js";\n' + importNeedle)
    .replace(signatureNeedle, "readAuthority(key: OperationKey)");
  assert.notEqual(mutant, declaration, "PRIVATE_SIGNATURE_MUTATION_NOT_APPLIED");
  assert.match(mutant, /readAuthority\(key: OperationKey\)/u);
  return mutant;
}
function changedPaths(before: FileInventory, after: FileInventory): readonly string[] {
  assert.deepEqual(after.map(file => file.path), before.map(file => file.path));
  return after.filter((file, index) => file.digest !== before[index]?.digest).map(file => file.path);
}

const assertCuratedCompositionDeclaration = (declaration: string): void => {
  for (const name of supportedCompositionTypes) {
    assert.match(
      declaration,
      new RegExp(`\\b${name}\\b`, "u"),
      `SUPPORTED_COMPOSITION_TYPE_MISSING: ${name}`,
    );
  }
  for (const name of privateCompositionTypes) {
    assert.doesNotMatch(
      declaration,
      new RegExp(`\\b${name}\\b`, "u"),
      `PRIVATE_COMPOSITION_TYPE: ${name}`,
    );
  }
};

test("package root exposes only supported V1 consumer contracts", async () => {
  assert.deepEqual(Object.keys(publicApi), ["CONTAINED_TURN_PROVIDER_DISPATCH_PURPOSE"]);
  const declarations = await readFile(new URL("../../dist/index.d.ts", import.meta.url), "utf8");
  assert.match(declarations, /ContainedTurnDispatchAuthorityV1/);
  for (const internalName of [
    "DispatchAuthorityHead",
    "DispatchConsumptionRepository",
    "DispatchControlClock",
    "DispatchDigest",
    "PersistedConsumption",
  ]) {
    assert.doesNotMatch(declarations, new RegExp(`\\b${internalName}\\b`));
  }
});

test("composition factories stay off the public package root", () => {
  assert.equal("createContainedTurnEgressGateway" in publicApi, false);
  assert.equal("containedTurnEgressProviderBindingDigest" in publicApi, false);
});

test("composition keeps its runtime surface while closing only supported type contracts", async () => {
  assert.deepEqual(Object.keys(compositionApi).toSorted(), [...compositionRuntimeExports]);
  const declaration = await readFile(
    new URL("../../dist/composition.d.ts", import.meta.url),
    "utf8",
  );
  assertCuratedCompositionDeclaration(declaration);
});

test("the composition privacy and closure oracle rejects missing or leaked contracts", async () => {
  const declaration = await readFile(
    new URL("../../dist/composition.d.ts", import.meta.url),
    "utf8",
  );
  assert.throws(
    () => assertCuratedCompositionDeclaration(
      declaration.replaceAll("PostgresDispatchAuthoritySnapshot", "RemovedSupportedType"),
    ),
    /SUPPORTED_COMPOSITION_TYPE_MISSING: PostgresDispatchAuthoritySnapshot/u,
  );
  assert.throws(
    () => assertCuratedCompositionDeclaration(`${declaration}\nexport type OperationKey = never;\n`),
    /PRIVATE_COMPOSITION_TYPE: OperationKey/u,
  );
});

async function assertExportedOperationKeyControl(
  context: TestContext,
  original: { readonly declaration: string; readonly mutant: string; readonly composition: string; readonly inputs: FileInventory },
): Promise<void> {
  const { declaration, mutant, composition, inputs } = original;
  const fixture = await createFixture(context);
  const before = await fixture.inventory();
  assert.deepEqual(before, inputs.filter(file => file.path !== "architecture/public-api/runtime-security.json"),
    "Explicit-export control must retain the original declaration and dependency closure.");
  const repositoryDeclaration = join(fixture.packageRoot, privateDeclaration);
  const barrelPath = join(fixture.packageRoot, "dist/composition.d.ts");
  const recordsPath = join(dirname(repositoryDeclaration), "records.d.ts");
  const records = await readFile(recordsPath, "utf8");
  assert.equal(await readFile(repositoryDeclaration, "utf8"), declaration);
  assert.equal(await readFile(barrelPath, "utf8"), composition);
  for (const alias of [
    'export type ConsumeKey = Parameters<DispatchConsumptionRepository["consumeAtomically"]>[0];',
    'export type OperationKey = Omit<ConsumeKey, "grantRequestId">;',
  ]) { assert.equal(records.split(alias).length - 1, 1); }
  assert.doesNotMatch(composition, /\b(?:ConsumeKey|OperationKey)\b/u);
  const explicitExport = 'export type { ConsumeKey, OperationKey } from "./features/contained-turn-dispatch-authority/adapters/outbound/postgres/records.js";';
  const exportedComposition = composition + "\n" + explicitExport + "\n";
  assert.equal(exportedComposition.split(explicitExport).length - 1, 1);
  await writeFile(repositoryDeclaration, mutant);
  await writeFile(barrelPath, exportedComposition);
  assert.equal(await readFile(recordsPath, "utf8"), records);
  assert.equal(await readFile(repositoryDeclaration, "utf8"), mutant);
  assert.deepEqual(changedPaths(before, await fixture.inventory()), [
    "packages/runtime-security/dist/composition.d.ts",
    "packages/runtime-security/" + privateDeclaration,
  ].toSorted());
  assert.throws(
    () => assertCuratedCompositionDeclaration(exportedComposition),
    /PRIVATE_COMPOSITION_TYPE: OperationKey/u,
  );
  await fixture.bootstrap();
  await fixture.check();
}

test("strict declaration extraction rejects a private type restored in a reachable signature", async t => {
  const fixture = await createFixture(t);
  await fixture.bootstrap();
  await fixture.check();
  const before = await fixture.inventory();
  const repositoryDeclaration = join(fixture.packageRoot, privateDeclaration);
  const barrelPath = join(fixture.packageRoot, "dist/composition.d.ts");
  const declaration = await readFile(repositoryDeclaration, "utf8");
  const composition = await readFile(barrelPath, "utf8");
  const mutant = operationKeyMutation(declaration);
  await writeFile(repositoryDeclaration, mutant);
  assert.deepEqual(changedPaths(before, await fixture.inventory()), [
    "packages/runtime-security/" + privateDeclaration,
  ]);
  assert.equal(await readFile(barrelPath, "utf8"), composition);
  assertCuratedCompositionDeclaration(composition);
  try { await fixture.check("forgotten-export"); }
  finally { await writeFile(repositoryDeclaration, declaration); }
  assert.equal(await readFile(repositoryDeclaration, "utf8"), declaration);
  assert.deepEqual(await fixture.inventory(), before);
  await fixture.check();
  await assertExportedOperationKeyControl(t, { declaration, mutant, composition, inputs: before });
});
