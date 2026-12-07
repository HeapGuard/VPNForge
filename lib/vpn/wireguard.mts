import type { ProfileEntry, ProfileIssue, WireGuardProfile } from "./types.mts";
import { addIssue, InvalidProfile, numberInRange, validHost, validNetwork } from "./validation.mts";

const interfaceKeys = new Set(["privatekey", "address", "dns", "listenport", "mtu", "table"]);
const peerKeys = new Set(["publickey", "presharedkey", "allowedips", "endpoint", "persistentkeepalive"]);
const hooks = new Set(["preup", "postup", "predown", "postdown", "saveconfig"]);

export function parseWireGuard(lines: string[], issues: ProfileIssue[]): WireGuardProfile {
  const control: ProfileEntry[] = [];
  const peers: ProfileEntry[][] = [];
  let section: ProfileEntry[] | undefined;
  const seen = new Set<string>();

  for (const [index, raw] of lines.entries()) {
    const line = index + 1;
    const text = raw.split("#", 1)[0].trim();
    if (!text) continue;
    if (/^\[interface\]$/i.test(text) && !section) {
      section = control;
      continue;
    }
    if (/^\[peer\]$/i.test(text) && section) {
      section = [];
      seen.clear();
      peers.push(section);
      continue;
    }
    const match = /^([a-z][a-z0-9]*)\s*=\s*(.+)$/i.exec(text);
    if (!section || !match) throw new InvalidProfile(line);
    const [, name, value] = match;
    const key = name.toLowerCase();
    const isInterface = section === control;
    if (!(isInterface ? interfaceKeys : peerKeys).has(key)) {
      addIssue(issues, hooks.has(key) ? "unsafe-option" : "unknown-option", line);
    } else if (!["address", "dns", "allowedips"].includes(key) && seen.has(key)) {
      addIssue(issues, "duplicate-option", line);
    }
    seen.add(key);
    section.push({ name: key, value, line });
  }
  if (!peers.length) throw new InvalidProfile();

  return {
    protocol: "wireguard",
    interface: {
      privateKey: keyFrom(control, "privatekey", true),
      addresses: list(control, "address", (value) => validNetwork(value, false)),
      dns: list(control, "dns", validHost),
      listenPort: numeric(control, "listenport", 0, 65535),
      mtu: numeric(control, "mtu", 1, 65535),
      table: option(control, "table")?.value ?? null,
      options: control,
    },
    peers: peers.map((entries) => {
      const endpoint = option(entries, "endpoint");
      if (endpoint) {
        const match = /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(endpoint.value);
        if (!match || !validHost(match[1])) throw new InvalidProfile(endpoint.line);
        numberInRange(match[2], 1, 65535, endpoint.line);
      }
      return {
        publicKey: keyFrom(entries, "publickey", true),
        presharedKey: keyFrom(entries, "presharedkey"),
        allowedIps: list(entries, "allowedips", (value) => validNetwork(value, true)),
        endpoint: endpoint?.value ?? null,
        keepalive: option(entries, "persistentkeepalive")?.value.toLowerCase() === "off"
          ? 0
          : numeric(entries, "persistentkeepalive", 0, 65535),
        options: entries,
      };
    }),
  };
}

function option(entries: ProfileEntry[], name: string) {
  return entries.find((entry) => entry.name === name);
}

function list(entries: ProfileEntry[], name: string, validate: (value: string) => boolean) {
  return entries.filter((entry) => entry.name === name).flatMap(({ value, line }) =>
    value.split(",").map((part) => {
      const item = part.trim();
      if (!validate(item)) throw new InvalidProfile(line);
      return item;
    }));
}

function keyFrom(entries: ProfileEntry[], name: string, required: true): string;
function keyFrom(entries: ProfileEntry[], name: string): string | null;
function keyFrom(entries: ProfileEntry[], name: string, required = false) {
  const entry = option(entries, name);
  if (!entry && !required) return null;
  if (!entry || !/^[a-z0-9+/]{42}[AEIMQUYcgkosw048]=$/i.test(entry.value) ||
      btoa(atob(entry.value)) !== entry.value) throw new InvalidProfile(entry?.line);
  return entry.value;
}

function numeric(entries: ProfileEntry[], name: string, minimum: number, maximum: number) {
  const entry = option(entries, name);
  return entry ? numberInRange(entry.value, minimum, maximum, entry.line) : null;
}
