import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { importBatchSchema } from "../lib/catalog/import-schema.mts";
import { importCatalog } from "../lib/catalog/catalog-import.mts";

function input() {
  return {
    version: 1,
    source: { url: "https://example.invalid/catalog", title: "Test source" },
    records: [{
      manufacturer: { slug: "vendor", name: "Vendor" },
      model: { slug: "model", name: "Model" },
      aliases: ["Alias", "Alias"],
      revision: "A1",
      region: "EU",
      firmware: { family: "Test firmware", version: "1.0" },
      claims: [{
        protocol: "wireguard",
        feature: "client",
        status: "supported",
        evidence: "hardware_test",
        checkedOn: "2026-12-07",
      }],
    }],
  };
}

test("rejects untrusted URLs, unknown fields, invalid claims and excessive records", () => {
  for (const url of ["https://user:pass@example.invalid/", "https://example.invalid/?key=secret", "file:///local"]) {
    const data = input();
    data.source.url = url;
    assert.equal(importBatchSchema.safeParse(data).success, false);
  }
  const data = input();
  assert.equal(importBatchSchema.safeParse({ ...data, admin: true }).success, false);
  assert.equal(importBatchSchema.safeParse({ ...data, records: Array(201).fill(data.records[0]) }).success, false);
  data.records[0].firmware = null;
  assert.equal(importBatchSchema.safeParse(data).success, false);
});

test("reviews and applies catalog changes atomically while preserving evidence", async () => {
  const db = new PGlite();
  try {
    for (const file of ["001-catalog.sql", "002-catalog-import.sql"]) {
      await db.exec(await readFile(new URL(`../db/${file}`, import.meta.url), "utf8"));
    }
    const raw = input();
    const label = "Untrusted ' ; label";
    raw.records[0].model.name = label;
    raw.records.push(structuredClone(raw.records[0]));
    const batch = importBatchSchema.parse(raw);
    assert.deepEqual(await counts(db), { models: 0, claims: 0, records: 0 });
    const preview = await importCatalog(db, batch);
    assert.equal(preview.insert, 1);
    assert.deepEqual(await counts(db), { models: 0, claims: 0, records: 0 });
    await assert.rejects(importCatalog(db, batch, "0".repeat(64)), /preview changed/);
    await importCatalog(db, batch, preview.review);
    const repeated = await importCatalog(db, batch);
    assert.equal(repeated.unchanged, 1);
    await importCatalog(db, batch, repeated.review);
    await assert.rejects(importCatalog(db, batch, preview.review), /preview changed/);

    const opposing = input();
    opposing.source = { url: "https://example.invalid/report", title: "Second source" };
    opposing.records[0].model.name = label;
    Object.assign(opposing.records[0].claims[0], { evidence: "community", status: "unsupported" });
    const disputed = importBatchSchema.parse(opposing);
    const dispute = await importCatalog(db, disputed);
    assert.equal(dispute.conflicts.length, 1);
    await assert.rejects(importCatalog(db, disputed, dispute.review), /Resolve reported conflicts/);
    assert.deepEqual(await counts(db), { models: 1, claims: 1, records: 1 });
    assert.equal((await db.query("SELECT name FROM router_models")).rows[0].name, label);
    assert.equal((await db.query("SELECT status FROM vpn_capability_claims")).rows[0].status, "supported");

    const failing = input();
    failing.records[0].model = { slug: "another-model", name: "Another model" };
    const fault = importBatchSchema.parse(failing);
    const faultPreview = await importCatalog(db, fault);
    await db.exec("ALTER TABLE catalog_import_records ADD CHECK (false) NOT VALID");
    await assert.rejects(importCatalog(db, fault, faultPreview.review), { code: "23514" });
    assert.deepEqual(await counts(db), { models: 1, claims: 1, records: 1 });
  } finally {
    await db.close();
  }
});

async function counts(db) {
  const { rows: [row] } = await db.query(`
    SELECT (SELECT count(*)::int FROM router_models) AS models,
      (SELECT count(*)::int FROM vpn_capability_claims) AS claims,
      (SELECT count(*)::int FROM catalog_import_records) AS records
  `);
  return row;
}
