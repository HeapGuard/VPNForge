import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { importCatalog } from "../lib/catalog/catalog-import.mts";
import { importBatchSchema } from "../lib/catalog/import-schema.mts";

const wireGuardKey = (byte) => Buffer.alloc(32, byte).toString("base64");

export const vpnFixtures = [
  {
    protocol: "wireguard",
    vendor: "Fixture Network One",
    model: "Fixture Gateway",
    revision: "B1",
    region: "EU",
    family: "Test Platform One",
    version: "2.0",
    fileName: "profile.conf",
    capabilities: ["routing-profile"],
    text: `[Interface]
PrivateKey = ${wireGuardKey(11)}
Address = 192.0.2.2/24
[Peer]
PublicKey = ${wireGuardKey(12)}
Endpoint = wg.example.invalid:51820
AllowedIPs = 192.0.2.0/24
`,
  },
  {
    protocol: "openvpn",
    vendor: "Fixture Network Two",
    model: "Fixture Gateway",
    revision: "C2",
    region: "US",
    family: "Test Platform Two",
    version: "3.1",
    fileName: "profile.ovpn",
    capabilities: ["routing-profile", "transport-udp", "option-dev", "option-remote-cert-tls", "inline-ca"],
    text: `client
dev tun
remote ovpn.example.invalid 1194
remote-cert-tls server
<ca>
synthetic certificate content
</ca>
`,
  },
];

export async function importFixtureCatalog(db) {
  const batch = importBatchSchema.parse({
    version: 1,
    source: { url: "https://example.invalid/imported-fixtures", title: "Test catalog import" },
    records: vpnFixtures.map((entry) => ({
      manufacturer: { name: entry.vendor, slug: entry.vendor.toLowerCase().replaceAll(" ", "-") },
      model: { name: entry.model, slug: "fixture-gateway" },
      aliases: ["Shared Alias"],
      revision: entry.revision,
      region: entry.region,
      firmware: { family: entry.family, version: entry.version },
      claims: [
        { feature: "client", setupMethod: "native-file" },
        ...entry.capabilities.map((feature) => ({ feature })),
      ].map((claim) => ({
        ...claim, protocol: entry.protocol, status: "supported", evidence: "manufacturer", checkedOn: "2026-12-07",
      })),
    })),
  });
  const preview = await importCatalog(db, batch);
  await importCatalog(db, batch, preview.review);
}

export async function importStarterCatalog(db) {
  const directory = new URL("../catalog/starter/", import.meta.url);
  const files = (await readdir(directory)).filter((file) => file.endsWith(".json")).sort();
  for (const file of files) {
    const data = await readFile(new URL(file, directory), "utf8");
    const batch = importBatchSchema.parse(JSON.parse(data));
    const preview = await importCatalog(db, batch);
    assert.deepEqual(preview.conflicts, []);
    assert.equal(preview.insert, batch.records.length);
    await importCatalog(db, batch, preview.review);
    const repeated = await importCatalog(db, batch);
    assert.equal(repeated.insert, 0);
    assert.equal(repeated.unchanged, batch.records.length);
  }
}
