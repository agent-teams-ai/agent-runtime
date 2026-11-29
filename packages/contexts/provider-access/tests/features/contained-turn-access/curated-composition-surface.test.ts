import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import * as composition from "../../../dist/composition.js";

const runtimeExports = [
  "OrdinaryCodexAuthCleanupIndeterminate",
  "OrdinaryCodexAuthRefused",
  "OrdinaryPaUnavailable",
  "createContainedTurnCredentialMaterializationAuthorizationV1",
  "createContainedTurnCredentialRenderingOwner",
  "createContainedTurnProviderAccessFeature",
  "createCredentialMaterializationRequestDigest",
  "createDispatchConsumptionRequestDigests",
  "createInMemoryContainedTurnDispatchConsumptionV1",
  "createInMemoryDispatchConsumptionRepository",
  "createMaterializationBindingRepository",
  "createOperationDispatchConsumption",
  "createOrdinaryCodexAuthCapture",
  "createPostgresCredentialRenderingOwner",
  "createPostgresCurrentProviderAccess",
  "createPostgresDispatchConsumption",
  "createPostgresMaterializationRepository",
  "createPostgresOperationDispatchConsumption",
  "createPostgresOrdinaryProviderAccessOwner",
  "createPostgresRouteSelectionOwner",
  "createSha256DispatchConsumptionDigest",
  "createStaticContainedTurnProviderAccessFeature",
  "dispatchOperationSchemaDigest",
  "materializationPostgresSchemaDigest",
  "routeSelectionDigest",
  "routeSelectionSchemaDigest",
  "snapshotRouteSelectionCurrent",
  "snapshotRouteSelectionFacts",
] as const;

const forbiddenCompositionTypes = [
  "AuthorizationOwnerSelector",
  "BindingSlot",
  "CredentialGenerationMaterialLifetime",
  "DispatchConsumeCommand",
  "MaterializationPostgresTransactions",
  "OperationCredentialMaterial",
  "PaOperationPublication",
  "PendingWrites",
  "PrivateCredentialField",
] as const;

const assertPrivateTypesStayClosed = (declaration: string): void => {
  for (const name of forbiddenCompositionTypes) {
    assert.doesNotMatch(declaration, new RegExp(`\\b${name}\\b`, "u"), `PRIVATE_COMPOSITION_TYPE: ${name}`);
  }
};

const assertPrivateTypesStayTransitivelyClosed = async (context: TestContext): Promise<void> => {
  const packageRoot = fileURLToPath(new URL("../../../", import.meta.url));
  const repositoryRoot = fileURLToPath(new URL("../../../../../../", import.meta.url));
  const { createNativePublicApiFixture } = await import(pathToFileURL(join(
    repositoryRoot, "scripts/architecture/public-api-oracle-test-support.ts",
  )).href) as {
    createNativePublicApiFixture(root: string): Promise<{
      bootstrap(): Promise<void>;
      check(): Promise<void>;
      dispose(): Promise<void>;
    }>;
  };
  const fixture = await createNativePublicApiFixture(packageRoot);
  context.after(() => fixture.dispose());
  await fixture.bootstrap();
  await fixture.check();
};

test("composition has an exact runtime surface and a curated type-only contract closure", async t => {
  assert.deepEqual(Object.keys(composition).toSorted(), [...runtimeExports]);
  const declaration = await readFile(new URL("../../../dist/composition.d.ts", import.meta.url), "utf8");
  assertPrivateTypesStayClosed(declaration);
  await assertPrivateTypesStayTransitivelyClosed(t);
  for (const name of [
    "CredentialGenerationField",
    "PostgresCredentialRenderingOwner",
    "PostgresDispatchConsumptionOwner",
    "PostgresMaterializationRepositoryOwner",
    "TrustedCredentialMaterialSeed",
  ]) {
    assert.match(declaration, new RegExp(`\\b${name}\\b`, "u"), `missing supported composition contract ${name}`);
  }
});

test("package root remains portable and the privacy oracle rejects a leaked implementation type", async () => {
  const rootDeclaration = await readFile(new URL("../../../dist/index.d.ts", import.meta.url), "utf8");
  for (const name of [
    "CredentialGenerationField",
    "DispatchBindingHead",
    "MaterializationAuthorizationRepository",
    "PostgresCredentialRenderingOwner",
    "TrustedCredentialMaterialSeed",
  ]) {
    assert.doesNotMatch(rootDeclaration, new RegExp(`\\b${name}\\b`, "u"));
  }
  assert.throws(
    () => assertPrivateTypesStayClosed(`${rootDeclaration}\nexport type PrivateCredentialField = never;\n`),
    /PRIVATE_COMPOSITION_TYPE: PrivateCredentialField/u,
  );
});
