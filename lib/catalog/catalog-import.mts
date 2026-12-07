import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import type { ImportBatch } from "./import-schema.mts";

type QueryClient = Pick<PoolClient, "query">;
type RecordInput = ImportBatch["records"][number];
type Claim = RecordInput["claims"][number];
type ReviewEntry = {
  manufacturer: string;
  model: string;
  revision: string | null;
  region: string | null;
  firmware: RecordInput["firmware"];
  aliases: string[];
  claims: Pick<Claim, "protocol" | "feature" | "setupMethod" | "status" | "evidence">[];
};

type Report = ReturnType<typeof reportFor>;

const digest = (data: unknown) => createHash("sha256").update(JSON.stringify(data)).digest("hex");
const keyOf = (...parts: unknown[]) => JSON.stringify(parts);

function reportFor(insert: number, unchanged: number, conflicts: string[], fingerprints: string[], pending: string[], records: ReviewEntry[]) {
  return { insert, unchanged, conflicts, records, review: digest({ insert, unchanged, conflicts, fingerprints, pending }) };
}

async function prepare(db: QueryClient, batch: ImportBatch) {
  const conflicts = new Set<string>();
  const entries = new Map<string, RecordInput>();
  const names = new Map<string, string>();
  const statuses = new Map<string, Claim["status"]>();

  function checkName(key: string, incoming: string, stored?: string) {
    const previous = stored ?? names.get(key);
    if (previous !== undefined && previous !== incoming) conflicts.add(`Name conflict for ${key}`);
    names.set(key, incoming);
  }

  const source = await db.query<{ title: string }>(
    "SELECT title FROM catalog_sources WHERE url = $1", [batch.source.url],
  );
  checkName("source", batch.source.title, source.rows[0]?.title);

  for (const record of batch.records) {
    const { manufacturer, model, revision, region, firmware } = record;
    const aliases = [...new Set(record.aliases)].sort();
    const claimsByValue = new Map(record.claims.map((claim) => [keyOf(claim), claim]));
    const claims = [...claimsByValue.keys()].sort().map((key) => claimsByValue.get(key)!);
    const normalized = { ...record, aliases, claims };
    const fingerprint = digest({ source: batch.source.url, record: normalized });
    if (entries.has(fingerprint)) continue;
    entries.set(fingerprint, normalized);

    const existing = await db.query<{ vendor: string; model: string | null }>(`
      SELECT vendor.name AS vendor, model.name AS model
      FROM manufacturers vendor
      LEFT JOIN router_models model ON model.manufacturer_id = vendor.id AND model.slug = $2
      WHERE vendor.slug = $1
    `, [manufacturer.slug, model.slug]);
    checkName(keyOf("manufacturer", manufacturer.slug), manufacturer.name, existing.rows[0]?.vendor);
    checkName(keyOf("model", manufacturer.slug, model.slug), model.name, existing.rows[0]?.model ?? undefined);

    if (!firmware || !claims.length) continue;
    const storedClaims = await db.query<{
      protocol: string; feature: string; setup_method: string | null; status: Claim["status"];
    }>(`
      SELECT c.protocol, c.feature, c.setup_method, c.status
      FROM vpn_capability_claims c
      JOIN router_variants v ON v.id = c.variant_id
      JOIN router_models m ON m.id = v.model_id
      JOIN manufacturers vendor ON vendor.id = m.manufacturer_id
      JOIN firmware_releases r ON r.id = c.release_id
      JOIN firmware_families f ON f.id = r.family_id
      WHERE vendor.slug = $1 AND m.slug = $2
        AND v.revision IS NOT DISTINCT FROM $3 AND v.region IS NOT DISTINCT FROM $4
        AND f.name = $5 AND r.version = $6 AND c.status <> 'unknown'
    `, [manufacturer.slug, model.slug, revision, region, firmware.family, firmware.version]);
    const scope = [manufacturer.slug, model.slug, revision, region, firmware.family, firmware.version];
    for (const claim of claims) {
      if (claim.status === "unknown") continue;
      const key = keyOf(...scope, claim.protocol, claim.feature, claim.setupMethod);
      const disputed = storedClaims.rows.some((stored) =>
        stored.protocol === claim.protocol && stored.feature === claim.feature &&
        stored.setup_method === claim.setupMethod && stored.status !== claim.status
      );
      if (disputed || (statuses.has(key) && statuses.get(key) !== claim.status)) {
        conflicts.add(`Capability conflict for ${key}`);
      }
      statuses.set(key, claim.status);
    }
  }

  const fingerprints = [...entries.keys()].sort();
  const imported = await db.query<{ fingerprint: string }>(
    "SELECT fingerprint FROM catalog_import_records WHERE fingerprint = ANY($1::text[])", [fingerprints],
  );
  for (const { fingerprint } of imported.rows) entries.delete(fingerprint);
  const pending = [...entries.keys()].sort();
  const records = pending.map((fingerprint) => {
    const { manufacturer, model, revision, region, firmware, aliases, claims } = entries.get(fingerprint)!;
    return {
      manufacturer: manufacturer.slug,
      model: model.slug,
      revision,
      region,
      firmware,
      aliases,
      claims: claims.map(({ protocol, feature, setupMethod, status, evidence }) =>
        ({ protocol, feature, setupMethod, status, evidence })),
    };
  });
  const report = reportFor(entries.size, imported.rows.length, [...conflicts].sort(), fingerprints, pending, records);
  return { entries, report };
}

async function writeRecord(db: QueryClient, sourceId: string, fingerprint: string, record: RecordInput) {
  const { manufacturer, model, aliases, revision, region, firmware, claims } = record;
  const { rows: [{ id: variantId }] } = await db.query<{ id: string }>(`
    WITH vendor AS (
      INSERT INTO manufacturers (slug, name) VALUES ($1, $2)
      ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug RETURNING id
    ), model AS (
      INSERT INTO router_models (manufacturer_id, slug, name)
      SELECT id, $3, $4 FROM vendor
      ON CONFLICT (manufacturer_id, slug) DO UPDATE SET slug = EXCLUDED.slug RETURNING id
    ), aliases AS (
      INSERT INTO router_aliases (model_id, alias)
      SELECT model.id, unnest($7::text[]) FROM model ON CONFLICT DO NOTHING
    )
    INSERT INTO router_variants (model_id, revision, region)
    SELECT id, $5, $6 FROM model
    ON CONFLICT (model_id, revision, region) DO UPDATE SET revision = EXCLUDED.revision RETURNING id::text
  `, [manufacturer.slug, manufacturer.name, model.slug, model.name, revision, region, aliases]);

  let releaseId: string | null = null;
  if (firmware) {
    const { rows: [{ id }] } = await db.query<{ id: string }>(`
      WITH family AS (
        INSERT INTO firmware_families (name) VALUES ($1)
        ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id
      ), release AS (
        INSERT INTO firmware_releases (family_id, version)
        SELECT id, $2 FROM family
        ON CONFLICT (family_id, version) DO UPDATE SET version = EXCLUDED.version RETURNING id
      ), link AS (
        INSERT INTO router_firmware (variant_id, release_id)
        SELECT $3, id FROM release ON CONFLICT DO NOTHING
      )
      SELECT id::text FROM release
    `, [firmware.family, firmware.version, variantId]);
    releaseId = id;
    for (const claim of claims) {
      await db.query(`
        INSERT INTO vpn_capability_claims
          (variant_id, release_id, source_id, protocol, feature, setup_method, status, evidence, checked_on, notes)
        SELECT $1::bigint, $2::bigint, $3::bigint, $4::text, $5::text, $6::text, $7::text, $8::text, $9::date, $10::text
        WHERE NOT EXISTS (
          SELECT 1 FROM vpn_capability_claims
          WHERE variant_id = $1 AND release_id = $2 AND source_id = $3
            AND protocol = $4 AND feature = $5 AND setup_method IS NOT DISTINCT FROM $6
            AND status = $7 AND evidence = $8 AND checked_on = $9 AND notes IS NOT DISTINCT FROM $10
        )
      `, [variantId, releaseId, sourceId, claim.protocol, claim.feature, claim.setupMethod,
        claim.status, claim.evidence, claim.checkedOn, claim.notes]);
    }
  }
  await db.query(`
    INSERT INTO catalog_import_records (fingerprint, source_id, variant_id, release_id, record)
    VALUES ($1, $2, $3, $4, $5::jsonb)
  `, [fingerprint, sourceId, variantId, releaseId, JSON.stringify(record)]);
}

export async function importCatalog(db: QueryClient, batch: ImportBatch, approval?: string): Promise<Report> {
  await db.query(approval ? "BEGIN ISOLATION LEVEL SERIALIZABLE" : "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    await db.query("SET LOCAL statement_timeout = '10s'");
    await db.query("SET LOCAL lock_timeout = '5s'");
    if (approval) {
      // Keep other catalog writers out while approval is rechecked and records are applied.
      await db.query(`
        LOCK TABLE manufacturers, router_models, router_aliases, router_variants, firmware_families,
          firmware_releases, router_firmware, catalog_sources, vpn_capability_claims, catalog_import_records
        IN SHARE ROW EXCLUSIVE MODE
      `);
    }

    const { entries, report } = await prepare(db, batch);
    if (approval) {
      if (report.review !== approval) throw new Error("The preview changed; review the batch again.");
      if (report.conflicts.length) throw new Error("Resolve reported conflicts before applying the batch.");
      if (entries.size) {
        const { rows: [{ id }] } = await db.query<{ id: string }>(`
          INSERT INTO catalog_sources (url, title) VALUES ($1, $2)
          ON CONFLICT (url) DO UPDATE SET url = EXCLUDED.url RETURNING id::text
        `, [batch.source.url, batch.source.title]);
        for (const [fingerprint, record] of entries) await writeRecord(db, id, fingerprint, record);
      }
    }
    await db.query("COMMIT");
    return report;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}
