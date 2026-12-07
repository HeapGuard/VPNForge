import type { ProfileIssue, VlessProfile } from "./types.mts";
import { addIssue, InvalidProfile, numberInRange, validHost } from "./validation.mts";

const knownOptions = new Set([
  "type", "security", "encryption", "flow", "sni", "alpn", "fp", "pbk", "sid", "spx",
  "host", "path", "headerType", "serviceName", "authority", "mode", "extra", "packetEncoding",
  "allowInsecure",
]);
const transports = new Set(["tcp", "raw", "ws", "grpc", "httpupgrade", "xhttp"]);

export function parseVless(text: string, issues: ProfileIssue[]): VlessProfile {
  if (/\s|%(?![\da-f]{2})/i.test(text)) throw new InvalidProfile();
  const url = URL.parse(text);
  if (!url || url.protocol !== "vless:" || !url.username || url.password ||
      !validHost(url.hostname) || (url.pathname !== "" && url.pathname !== "/")) throw new InvalidProfile();

  const id = decode(url.username);
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) {
    // Xray supports other IDs, but this importer only recognizes UUID authentication.
    addIssue(issues, "unsupported-authentication");
  }
  const options = [...url.searchParams.entries()];
  const seen = new Set<string>();
  for (const [name, value] of options) {
    if (/[\p{Cc}\uFFFD]/u.test(name + value)) throw new InvalidProfile();
    if (seen.has(name)) addIssue(issues, "duplicate-option");
    if (!knownOptions.has(name)) addIssue(issues, "unknown-option");
    seen.add(name);
  }
  const get = (name: string) => url.searchParams.get(name);
  const transport = get("type") ?? "tcp";
  const security = get("security") ?? "none";
  if (!transports.has(transport)) addIssue(issues, "unsupported-transport");
  if (security !== "tls" && security !== "reality") addIssue(issues, "unsupported-security");
  if (get("allowInsecure") !== null && !["0", "false"].includes(get("allowInsecure")!)) {
    addIssue(issues, "unsafe-option");
  }
  const flow = get("flow");
  if (flow && flow !== "xtls-rprx-vision") addIssue(issues, "unknown-option");
  if (security === "reality" && (!get("pbk") || !get("sni"))) {
    throw new InvalidProfile();
  }
  if (get("encryption") !== null && get("encryption") !== "none") {
    addIssue(issues, "unsupported-security");
  }

  return {
    protocol: "vless",
    endpoint: { host: url.hostname, port: numberInRange(url.port, 1, 65535) },
    id,
    label: decode(url.hash.slice(1)),
    transport,
    security,
    flow,
    options,
  };
}

function decode(value: string) {
  try {
    const decoded = decodeURIComponent(value);
    if (!/\p{Cc}/u.test(decoded)) return decoded;
  } catch {
    // Report a fixed error without quoting the input.
  }
  throw new InvalidProfile();
}
