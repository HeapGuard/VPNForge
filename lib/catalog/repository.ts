import { Pool } from "pg";
import { pageSize, routerDetails, searchRouters } from "./queries";
import type { RouterDetails, RouterSummary } from "./types";

let pool: Pool | undefined;

export function catalogConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

function database() {
  if (pool) return pool;

  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
  });
  pool.on("error", (error) => console.error("Idle catalog connection failed", error.name));
  return pool;
}

export async function findRouters(query: string, page: number) {
  const { rows } = await database().query<RouterSummary>(searchRouters, [
    query,
    pageSize + 1,
    (page - 1) * pageSize,
  ]);
  return { entries: rows.slice(0, pageSize), hasNext: rows.length > pageSize };
}

export async function getRouter(id: string) {
  const { rows } = await database().query<RouterDetails>(routerDetails, [id]);
  return rows[0] ?? null;
}
