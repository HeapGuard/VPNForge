import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pageSize, routerDetails, searchRouters } from "../lib/catalog/queries.ts";

const db = new PGlite();

before(async () => {
  await db.exec(await readFile(new URL("../db/001-catalog.sql", import.meta.url), "utf8"));
  await db.exec(`
    INSERT INTO manufacturers (name, slug) VALUES ('Vendor A', 'a'), ('Vendor B', 'b');
    INSERT INTO router_models (manufacturer_id, name, slug)
      VALUES (1, 'Shared name', 'shared'), (2, 'Shared name', 'shared');
    INSERT INTO router_aliases VALUES (1, 'Alternate name'), (1, 'Alternate');
    INSERT INTO router_variants (model_id, revision, region)
      VALUES (1, 'A1', 'EU'), (1, 'A1', 'US'), (1, 'A2', 'EU');
    INSERT INTO firmware_families (name) VALUES ('Family');
    INSERT INTO firmware_releases (family_id, version) VALUES (1, '1.0'), (1, '2.0');
    INSERT INTO router_firmware VALUES (1, 1), (2, 2);
    INSERT INTO router_models (manufacturer_id, name, slug)
      SELECT 1, 'Series ' || lpad(i::text, 2, '0'), 'series-' || i FROM generate_series(1, 12) i;
  `);
});

after(() => db.close());

test("searches manufacturer, model and aliases without duplicate rows", async () => {
  const search = async (term) => (await db.query(searchRouters, [term, pageSize, 0])).rows;
  assert.deepEqual((await search("shared")).map(({ manufacturer }) => manufacturer), ["Vendor A", "Vendor B"]);
  assert.equal((await search("VeNdOr B shared")).length, 1);
  assert.equal((await search("alternate")).length, 1);
  assert.deepEqual(await search("%"), []);
});

test("paginates search results in stable order", async () => {
  const first = await db.query(searchRouters, ["series", pageSize, 0]);
  const second = await db.query(searchRouters, ["series", pageSize, pageSize]);
  assert.equal(first.rows.length, pageSize);
  assert.deepEqual(second.rows.map(({ model }) => model), ["Series 11", "Series 12"]);
});

test("keeps firmware tied to its exact variant and handles missing records", async () => {
  const { rows: [router] } = await db.query(routerDetails, ["1"]);
  assert.deepEqual(router.variants.map(({ revision, region, firmwares }) => [
    revision, region, firmwares.map(({ version }) => version),
  ]), [["A1", "EU", ["1.0"]], ["A1", "US", ["2.0"]], ["A2", "EU", []]]);
  assert.deepEqual((await db.query(routerDetails, ["2"])).rows[0].variants, []);
  assert.deepEqual((await db.query(routerDetails, ["999"])).rows, []);
});
