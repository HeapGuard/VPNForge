import assert from "node:assert/strict";
import { test } from "node:test";
import { checkCompatibility, safeSourceUrl } from "../lib/vpn/compatibility.mts";
import { parseProfile } from "../lib/vpn/parse-profile.mts";

const imported = parseProfile("vless://b3f09d4b-38d5-470c-a2e4-f76af352d3e2@vpn.example.invalid:443?security=tls");
assert.equal(imported.ok, true);
const { profile } = imported;

const claim = (feature, setupMethod = null, status = "supported") => ({
  protocol: "vless", feature, setupMethod, status,
  evidence: "manufacturer", checkedOn: "2026-12-07",
  sourceTitle: "Test", sourceUrl: "https://example.invalid/docs",
});

const base = [
  claim("client", "native-file"),
  claim("routing-profile"), claim("transport-tcp"), claim("security-tls"),
];

function firmware(claims, id = "1") {
  return { id, family: "Test firmware", version: id, claims };
}

function variant(...firmwares) {
  return { id: "1", revision: "A1", region: "EU", firmwares };
}

test("requires explicit method, profile parameters and routing support", () => {
  const full = variant(firmware(base));
  const result = checkCompatibility(full, "1", profile, "profile", true);
  assert.equal(result.status, "confirmed");
  assert.equal(result.setup.method, "native-file");
  assert.equal(checkCompatibility(full, "1", profile, "split-tunnel", true).status, "unknown");
  assert.equal(checkCompatibility(full, "1", { ...profile, transport: "xhttp" }, "profile", true).status, "unknown");
  assert.equal(checkCompatibility(full, "1", profile, "profile", false).reason, "profile");
  assert.equal(checkCompatibility(full, "1", { ...profile, options: [...profile.options, ["path", "/private"]] }, "profile", true).status, "unknown");
  assert.equal(checkCompatibility({ ...full, region: null }, "1", profile, "profile", true).reason, "device");
  assert.equal(checkCompatibility(full, "999", profile, "profile", true).reason, "firmware");
});

test("prioritizes built-in methods and treats disputed capabilities as unknown", () => {
  const competing = variant(firmware([claim("client", "package-file"), ...base]));
  assert.equal(checkCompatibility(competing, "1", profile, "profile", true).setup.method, "native-file");
  const conflicting = variant(firmware([...base, claim("security-tls", null, "unsupported")]));
  const result = checkCompatibility(conflicting, "1", profile, "profile", true);
  assert.equal(result.status, "unknown");
  assert.equal(result.findings.find(({ feature }) => feature === "security-tls").sources.length, 2);
});

test("reports explicit rejection and offers alternative firmware without exporting for it", () => {
  const evidence = variant(firmware([claim("client", null, "unsupported")]), firmware(base, "2"));
  const result = checkCompatibility(evidence, "1", profile, "profile", true);
  assert.equal(result.status, "unsupported");
  assert.equal(result.setup, undefined);
  assert.equal(result.alternative.firmware.id, "2");
});

test("accepts only HTTPS source links without credentials or URL secrets", () => {
  for (const url of ["javascript:alert(1)", "https://user:pass@example.invalid/docs", "http://example.invalid", "https://example.invalid/?token=test"]) {
    assert.equal(safeSourceUrl(url), null);
  }
  assert.equal(safeSourceUrl("https://example.invalid/docs"), "https://example.invalid/docs");
});
