import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export const legacySourceCommit = "2e4d132ada51aaaf6a8e6c62e7b9f29408d88acb";
export const legacySourcePaths = ["pnpm-lock.yaml", "package.json",
  "architecture/foundation/docs-consumer-integration.json", "architecture/foundation/docs-protocol.yaml"] as const;
type LegacySourcePath = typeof legacySourcePaths[number];
function mapping(value: unknown): Record<string, unknown> {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}
function text(value: unknown): string { assert.equal(typeof value, "string"); return String(value); }
const objectId = (type: string, bytes: Buffer) => createHash("sha1")
  .update(Buffer.from(`${type} ${bytes.length}\0`)).update(bytes).digest("hex");

/** Authenticate four historical inputs without a network or a deep Git checkout. */
export async function loadLegacyManagedTargetSource(root = new URL("./fixtures/legacy-managed-target/", import.meta.url)) {
  const fixture = mapping(JSON.parse(await readFile(new URL("source.json", root), "utf8")));
  assert.equal(fixture["schemaVersion"], 1);
  assert.equal(fixture["repository"], "agent-teams-ai/agent-runtime");
  assert.equal(fixture["commit"], legacySourceCommit);
  const objects = mapping(fixture["objects"]);
  function object(type: string, id: string): Buffer {
    const entry = mapping(objects[id]);
    assert.equal(entry["type"], type);
    const bytes = Buffer.from(text(entry["bytes"]), "base64");
    assert.equal(objectId(type, bytes), id, "historical Git object identity drift");
    return bytes;
  }
  const tree = /^tree ([0-9a-f]{40})$/mu.exec(object("commit", legacySourceCommit).toString("utf8"))?.[1];
  assert.ok(tree);
  function treeEntry(id: string, name: string, expectedMode: string): string {
    const bytes = object("tree", id);
    let selected: string | undefined;
    for (let offset = 0; offset < bytes.length;) {
      const space = bytes.indexOf(0x20, offset), nul = bytes.indexOf(0, space + 1);
      assert.ok(space > offset && nul > space && nul + 21 <= bytes.length);
      if (bytes.toString("utf8", space + 1, nul) === name) {
        assert.equal(selected, undefined);
        assert.equal(bytes.toString("ascii", offset, space), expectedMode);
        selected = bytes.subarray(nul + 1, nul + 21).toString("hex");
      }
      offset = nul + 21;
    }
    assert.ok(selected, "historical source path missing from Git tree");
    return selected;
  }
  assert.ok(Array.isArray(fixture["files"]));
  const files = fixture["files"].map(mapping);
  assert.deepEqual(files.map(file => file["path"]), [...legacySourcePaths]);
  const retained = new Map<LegacySourcePath, Buffer>();
  for (const [index, path] of legacySourcePaths.entries()) {
    const entry = files[index]; assert.ok(entry);
    const parts = path.split("/");
    let parent = tree;
    for (const part of parts.slice(0, -1)) { parent = treeEntry(parent, part, "40000"); }
    const leaf = parts.at(-1); assert.ok(leaf);
    const blob = treeEntry(parent, leaf, "100644");
    assert.equal(entry["blob"], blob, "historical source blob binding drift");
    const bytes = await readFile(new URL(`source/${path}`, root));
    assert.equal(bytes.length, entry["byteLength"]);
    assert.equal(objectId("blob", bytes), blob, "historical source bytes drift");
    assert.equal(createHash("sha256").update(bytes).digest("hex"), entry["sha256"]);
    retained.set(path, bytes);
  }
  return (path: LegacySourcePath): Buffer => {
    const bytes = retained.get(path); assert.ok(bytes);
    return Buffer.from(bytes);
  };
}
