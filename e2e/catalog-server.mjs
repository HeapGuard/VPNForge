import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

import { importFixtureCatalog, importStarterCatalog } from "./catalog-fixture.mjs";

const db = new PGlite();
const socket = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 5 });

try {
  for (const file of ["001-catalog.sql", "002-catalog-import.sql", "003-compatibility.sql"]) {
    await db.exec(await readFile(new URL(`../db/${file}`, import.meta.url), "utf8"));
  }
  await db.exec(`
    INSERT INTO manufacturers (name, slug) VALUES ('Test Vendor', 'test-vendor');
    INSERT INTO router_models (manufacturer_id, name, slug) VALUES (1, 'Test Model', 'test-model');
    INSERT INTO router_variants (model_id, revision, region) VALUES (1, 'A1', 'EU');
    INSERT INTO firmware_families (name) VALUES ('Test Firmware');
    INSERT INTO firmware_releases (family_id, version) VALUES (1, '1.0');
    INSERT INTO router_firmware VALUES (1, 1);
    INSERT INTO catalog_sources (url, title) VALUES ('https://example.invalid/fixture', 'Test source');
    INSERT INTO vpn_capability_claims
      (variant_id, release_id, source_id, protocol, feature, setup_method, status, evidence, checked_on)
    SELECT 1, 1, 1, 'vless', feature, method, 'supported', 'manufacturer', '2026-12-07'
    FROM (VALUES ('client', 'native-file'), ('routing-profile', NULL), ('transport-tcp', NULL), ('security-tls', NULL))
      AS claims(feature, method);
  `);
  await importFixtureCatalog(db);
  await db.exec(await readFile(new URL("../ops/catalog-roles.sql", import.meta.url), "utf8"));
  await db.exec("SET ROLE vpnforge_catalog_importer");
  await importStarterCatalog(db);
  await db.exec("RESET ROLE; SET ROLE vpnforge_catalog_reader");
  await socket.start();
  const port = process.env.PLAYWRIGHT_PORT ?? "3191";
  const origin = `http://127.0.0.1:${port}`;
  const next = spawn(process.execPath, [
    "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", port,
  ], {
    stdio: "inherit",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", DATABASE_URL: `postgresql://postgres@${socket.getServerConn()}/postgres` },
  });

  const nextClosed = once(next, "close");
  try {
    await waitForServer(origin, next);
    const runner = spawn(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)], {
      stdio: "inherit",
      env: { ...process.env, PLAYWRIGHT_BASE_URL: origin, PLAYWRIGHT_FIXTURE_CATALOG: "1" },
    });
    const [exitCode] = await once(runner, "close");
    process.exitCode = exitCode ?? 1;
  } finally {
    if (next.exitCode === null && next.signalCode === null) next.kill();
    await nextClosed;
  }
} finally {
  await socket.stop();
  await db.close();
}

async function waitForServer(origin, child) {
  for (let attempt = 0; attempt < 40 && child.exitCode === null; attempt += 1) {
    try {
      const response = await fetch(origin, { signal: AbortSignal.timeout(1000) });
      await response.body?.cancel();
      if (response.ok && child.exitCode === null) return;
    } catch {
      // The production server can take a moment to bind its port.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("The browser test server did not start. Run the production build first.");
}
