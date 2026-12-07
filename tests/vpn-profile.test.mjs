import assert from "node:assert/strict";
import { test } from "node:test";
import { maxProfileBytes, parseProfile } from "../lib/vpn/parse-profile.mts";

const id = "b3f09d4b-38d5-470c-a2e4-f76af352d3e2";
const key = (digit) => Buffer.alloc(32, digit).toString("base64");
const wireguard = `[Interface]
PrivateKey = ${key(1)}
Address = 10.1.0.2/24, fd00::2/64
Address = 10.2.0.2/24
DNS = 10.1.0.1, fd00::1, vpn.example.invalid
[Peer]
PublicKey = ${key(2)}
PresharedKey = ${key(3)}
AllowedIPs = 0.0.0.0/0, ::/0
Endpoint = [2001:db8::1]:51820
PersistentKeepalive = 25
[Peer]
PublicKey = ${key(4)}
AllowedIPs = 192.0.2.0/24`;
const openvpn = `client
dev tun
proto udp6
remote vpn.example.invalid 1194 udp6
remote "backup.example.invalid" 443 tcp-client ; comment
remote-cert-tls server
verify-x509-name "VPN server" name
auth-user-pass
<ca>
synthetic certificate content
</ca>`;

test("preserves VLESS transport, security and encoded options", () => {
  const result = parseProfile(`vless://${id}@[2001:db8::1]:443?type=xhttp&security=reality&sni=vpn.example.invalid&pbk=public&path=%2Fa+b&mode=auto&flow=xtls-rprx-vision#Example%20label`);
  assert.equal(result.ok, true);
  assert.equal(result.canExport, true);
  assert.equal(result.profile.transport, "xhttp");
  assert.equal(result.profile.security, "reality");
  assert.equal(result.profile.flow, "xtls-rprx-vision");
  assert.equal(result.profile.label, "Example label");
  assert.deepEqual(result.profile.endpoint, { host: "[2001:db8::1]", port: 443 });
  assert.equal(new Map(result.profile.options).get("path"), "/a b");
});

test("blocks unsupported and potentially unsafe VLESS options", () => {
  const result = parseProfile(`vless://${id}@vpn.example.invalid:443?security=tls&type=other&type=raw&allowInsecure=true&other=value`);
  assert.equal(result.ok, true);
  assert.equal(result.canExport, false);
  assert.ok(result.issues.some(({ code }) => code === "duplicate-option"));
  assert.ok(result.issues.some(({ code }) => code === "unsafe-option"));
  assert.ok(result.issues.some(({ code }) => code === "unknown-option"));
  assert.ok(result.issues.some(({ code }) => code === "unsupported-transport"));
});

test("preserves WireGuard peers, addresses, DNS and mixed routes", () => {
  const result = parseProfile(wireguard);
  assert.equal(result.ok, true);
  assert.equal(result.canExport, true);
  assert.deepEqual(result.profile.interface.addresses, ["10.1.0.2/24", "fd00::2/64", "10.2.0.2/24"]);
  assert.deepEqual(result.profile.interface.dns, ["10.1.0.1", "fd00::1", "vpn.example.invalid"]);
  assert.deepEqual(result.profile.peers[0].allowedIps, ["0.0.0.0/0", "::/0"]);
  assert.equal(result.profile.peers[0].presharedKey, key(3));
  assert.equal(result.profile.peers[1].endpoint, null);

  const unsafe = parseProfile(wireguard.replace("[Peer]", "PostUp = inert text\n[Peer]"));
  assert.equal(unsafe.canExport, false);
  assert.deepEqual(unsafe.issues, [{ code: "unsafe-option", line: 6 }]);
  assert.equal(parseProfile(wireguard.replace("::/0", "::/129")).ok, false);
});

test("preserves OpenVPN remotes and inert inline data", () => {
  const result = parseProfile(openvpn);
  assert.equal(result.ok, true);
  assert.equal(result.canExport, true);
  assert.deepEqual(result.profile.remotes, [
    { host: "vpn.example.invalid", port: 1194, transport: "udp6" },
    { host: "backup.example.invalid", port: 443, transport: "tcp-client" },
  ]);
  assert.equal(result.profile.blocks[0].value, "synthetic certificate content");
  assert.deepEqual(result.profile.directives.find(({ name }) => name === "verify-x509-name").args, ["VPN server", "name"]);
  const unsafe = parseProfile(openvpn + "\nup inert-command\nkey /external.key");
  assert.equal(unsafe.canExport, false);
  assert.deepEqual(unsafe.issues.map(({ code }) => code), ["unsafe-option", "external-file"]);
  assert.equal(parseProfile(openvpn.replace("</ca>", "")).ok, false);
});

test("returns fixed errors without echoing secrets and applies a UTF-8 byte limit", () => {
  assert.deepEqual(parseProfile("  "), { ok: false, code: "empty" });
  assert.deepEqual(parseProfile("https://subscription.example.invalid/token"), { ok: false, code: "unsupported-format" });
  assert.deepEqual(parseProfile("é".repeat(maxProfileBytes / 2 + 1)), { ok: false, code: "too-large" });
  assert.deepEqual(parseProfile(wireguard.replace(key(1), "sensitive-broken-key")),
    { ok: false, code: "invalid-profile", line: 2 });
  assert.deepEqual(parseProfile(`vless://${id}@vpn.example.invalid:443?security=tls&path=%00`),
    { ok: false, code: "invalid-profile" });
  assert.deepEqual(parseProfile(openvpn + "\nremote \u0000"), { ok: false, code: "invalid-profile", line: 12 });
});
