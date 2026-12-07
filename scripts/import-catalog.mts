import { open } from "node:fs/promises";
import process from "node:process";
import { Client } from "pg";
import { importCatalog } from "../lib/catalog/catalog-import.mts";
import { importBatchSchema, maxImportBytes } from "../lib/catalog/import-schema.mts";

async function readBatch(path: string) {
  const file = await open(path, "r");
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > maxImportBytes) throw new Error("Expected a JSON file up to 1 MiB.");
    const buffer = Buffer.alloc(maxImportBytes + 1);
    let total = 0;
    while (total < buffer.length) {
      const { bytesRead } = await file.read(buffer, total, buffer.length - total, total);
      if (!bytesRead) break;
      total += bytesRead;
    }
    if (total > maxImportBytes) throw new Error("The file exceeded 1 MiB.");
    try {
      return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, total))) as unknown;
    } catch {
      throw new Error("The file must contain valid UTF-8 JSON.");
    }
  } finally {
    await file.close();
  }
}

async function main() {
  const [path, flag, approval, ...rest] = process.argv.slice(2);
  if (!path || rest.length || (flag !== undefined && (flag !== "--apply" || !/^[0-9a-f]{64}$/.test(approval ?? "")))) {
    throw new Error("Usage: pnpm catalog:import <file.json> [--apply <review hash>]");
  }
  const parsed = importBatchSchema.safeParse(await readBatch(path));
  if (!parsed.success) {
    const issues = parsed.error.issues.map(({ path, code }) => ({ path, code }));
    console.error(JSON.stringify({ invalidFields: issues.slice(0, 30) }, null, 2));
    process.exitCode = 1;
    return;
  }
  const connectionString = process.env.CATALOG_IMPORT_DATABASE_URL;
  if (!connectionString) throw new Error("Set CATALOG_IMPORT_DATABASE_URL for the import database role.");
  const db = new Client({ connectionString, connectionTimeoutMillis: 5000 });
  try {
    await db.connect();
    const result = await importCatalog(db, parsed.data, approval);
    console.log(JSON.stringify({ mode: approval ? "apply" : "preview", ...result }, null, 2));
    if (result.conflicts.length) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main().catch((error: unknown) => {
  if (error instanceof Error && "code" in error) {
    console.error("Catalog import failed.", { code: error.code });
  } else {
    console.error(error instanceof Error ? error.message : "Catalog import failed.");
  }
  process.exitCode = 1;
});
