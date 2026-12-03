import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { legacySourceCommit, legacySourcePaths, loadLegacyManagedTargetSource } from "./legacy-managed-target-source.ts";

const fixture = new URL("./fixtures/legacy-managed-target/", import.meta.url);
test("legacy synthetic target uses four authenticated immutable source inputs", async () => {
  assert.equal(legacySourceCommit, "2e4d132ada51aaaf6a8e6c62e7b9f29408d88acb");
  const read = await loadLegacyManagedTargetSource();
  assert.equal(legacySourcePaths.length, 4);
  const manifest = JSON.parse(read("package.json").toString("utf8"));
  assert.equal(manifest.packageManager, "pnpm@11.18.0");
  assert.equal(manifest.devDependencies["@agent-teams/engineering-foundation"], "1.7.2");
  const profile = JSON.parse(read("architecture/foundation/docs-consumer-integration.json").toString("utf8"));
  assert.equal(profile.schemaVersion, 3);
  assert.equal(profile.cohort.cohortId, "docs-2026-10-03-stable31");
  assert.match(read("architecture/foundation/docs-protocol.yaml").toString("utf8"), /^schemaVersion: 3$/mu);
  read("package.json").fill(0);
  assert.equal(JSON.parse(read("package.json").toString("utf8")).packageManager, "pnpm@11.18.0");
});
for (const mutation of ["commit", "blob", "tree", "source"]) {
  test(`legacy source authentication rejects ${mutation} drift`, async t => {
    const root = await mkdtemp(join(tmpdir(), "TEST-runtime-legacy-source-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    await cp(fixture, root, { recursive: true });
    const manifestPath = join(root, "source.json");
    const record = JSON.parse(await readFile(manifestPath, "utf8"));
    if (mutation === "commit") { record.commit = "0".repeat(40); }
    if (mutation === "blob") { record.files[0].blob = record.files[1].blob; }
    if (mutation === "tree") {
      const id = Object.keys(record.objects).find(id => record.objects[id].type === "tree");
      assert.ok(id);
      record.objects[id].bytes = Buffer.from("changed tree").toString("base64");
    }
    if (mutation === "source") {
      const bytes = Buffer.from('{"packageManager":"TEST-tampered"}\n');
      await writeFile(join(root, "source/package.json"), bytes);
      record.files[1].byteLength = bytes.length;
      record.files[1].sha256 = createHash("sha256").update(bytes).digest("hex");
    }
    await writeFile(manifestPath, JSON.stringify(record));
    await assert.rejects(loadLegacyManagedTargetSource(pathToFileURL(`${root}/`)), assert.AssertionError);
  });
}
