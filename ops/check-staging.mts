import { readFile, readdir } from "node:fs/promises";
import { importBatchSchema } from "../lib/catalog/import-schema.mts";

function parseOrigin(value: string) {
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Provide an HTTPS origin without a path, query, credentials or fragment.");
  }
  return url.origin;
}

async function checkPage(url: string) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Unexpected HTTP status: ${response.status}.`);

  const policy = response.headers.get("content-security-policy") ?? "";
  const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec(policy)?.[1];
  if (!nonce || !policy.includes("frame-ancestors 'none'") || policy.includes("'unsafe-eval'") ||
      response.headers.get("referrer-policy") !== "no-referrer" ||
      response.headers.get("x-content-type-options") !== "nosniff" ||
      response.headers.get("x-frame-options") !== "DENY" ||
      !response.headers.get("cache-control")?.includes("no-store")) {
    throw new Error("The staging security headers are missing or weakened.");
  }
  return { nonce, html: await response.text() };
}

async function main() {
  const [argument, ...rest] = process.argv.slice(2);
  if (!argument || rest.length) throw new Error("Usage: pnpm ops:check-staging <https-origin>");
  const origin = parseOrigin(argument);
  const home = await checkPage(origin);
  const directory = new URL("../catalog/starter/", import.meta.url);
  const files = (await readdir(directory)).filter((file) => file.endsWith(".json")).sort();
  if (!files.length) throw new Error("No starter catalog files were found.");

  for (const file of files) {
    const input: unknown = JSON.parse(await readFile(new URL(file, directory), "utf8"));
    const batch = importBatchSchema.parse(input);
    for (const record of batch.records) {
      const query = new URLSearchParams({ q: record.aliases[0] ?? record.model.name });
      const result = await checkPage(`${origin}/?${query}`);
      if (result.nonce === home.nonce) throw new Error("The staging page reused a CSP nonce.");
      const expected = `${record.manufacturer.name} ${record.model.name}`;
      const html = result.html.replace(/<!--[\s\S]*?-->/g, "");
      if (!html.includes(expected)) throw new Error(`Catalog search did not return ${expected}.`);
      console.log(`HTTPS catalog search: ${expected}`);
    }
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Staging verification failed.";
  const cause = error instanceof Error ? error.cause : undefined;
  console.error(cause instanceof Error && "code" in cause ? `${message} (${cause.code})` : message);
  process.exitCode = 1;
});
