import type { OpenVpnProfile, ProfileEntry, ProfileIssue } from "./types.mts";
import { addIssue, InvalidProfile, numberInRange, validHost } from "./validation.mts";

const inline = new Set(["ca", "cert", "key", "tls-auth", "tls-crypt", "tls-crypt-v2", "pkcs12", "crl-verify", "extra-certs", "auth-user-pass"]);
const credentialFiles = new Set([...inline, "config", "askpass", "http-proxy-user-pass"]);
const executable = new Set([
  "script-security", "up", "down", "down-pre", "route-up", "route-pre-down", "ipchange", "plugin",
  "tls-verify", "auth-user-pass-verify", "client-connect", "client-disconnect", "learn-address",
  "management", "management-client", "iproute",
]);
const passive = new Set([
  "client", "tls-client", "dev", "dev-type", "nobind", "persist-key", "persist-tun", "pull",
  "remote-cert-tls", "verify-x509-name", "peer-fingerprint", "tls-version-min", "tls-version-max",
  "auth", "cipher", "data-ciphers", "data-ciphers-fallback", "key-direction", "auth-nocache",
  "resolv-retry", "connect-retry", "connect-retry-max", "connect-timeout", "explicit-exit-notify",
  "remote-random", "remote-random-hostname", "verb", "mute", "ping", "ping-restart", "reneg-sec",
  "route", "route-ipv6", "route-nopull", "redirect-gateway", "redirect-private", "dhcp-option",
  "pull-filter", "tun-mtu", "mssfix", "topology", "float", "port", "rport",
]);
const transports = new Set(["udp", "udp4", "udp6", "tcp-client", "tcp4-client", "tcp6-client", "tcp", "tcp4", "tcp6"]);

export function looksLikeOpenVpn(lines: string[]) {
  return lines.some((line) => /^(?:--)?(?:client|tls-client|remote|proto|dev|<ca>)(?:\s|$)/i.test(line.trim()));
}

export function parseOpenVpn(lines: string[], issues: ProfileIssue[]): OpenVpnProfile {
  const directives: OpenVpnProfile["directives"] = [];
  const remotes: OpenVpnProfile["remotes"] = [];
  const blocks: ProfileEntry[] = [];
  const seenBlocks = new Set<string>();
  let block: { name: string; line: number; content: string[] } | undefined;
  let transport: string | undefined;
  let client = false;

  for (const [index, raw] of lines.entries()) {
    const line = index + 1;
    const text = raw.trim();
    if (block) {
      if (text === `</${block.name}>`) {
        if (!block.content.join("").trim()) throw new InvalidProfile(block.line);
        blocks.push({ name: block.name, line: block.line, value: block.content.join("\n") });
        block = undefined;
      } else {
        block.content.push(raw);
      }
      continue;
    }
    if (!text || /^[#;]/.test(text)) continue;
    const openingTag = /^<([a-z0-9-]+)>$/.exec(text);
    if (openingTag) {
      const name = openingTag[1];
      if (!inline.has(name)) addIssue(issues, "unsupported-block", line);
      if (seenBlocks.has(name)) addIssue(issues, "duplicate-option", line);
      seenBlocks.add(name);
      block = { name, line, content: [] };
      continue;
    }

    const [option, ...args] = tokenize(text, line);
    if (!option) continue;
    const name = option.replace(/^--/, "");
    if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new InvalidProfile(line);
    directives.push({ name, args, line });
    if (name === "client" || name === "tls-client") {
      if (args.length) throw new InvalidProfile(line);
      client = true;
    } else if (name === "proto") {
      if (args.length !== 1) throw new InvalidProfile(line);
      if (transport !== undefined) addIssue(issues, "duplicate-option", line);
      transport = args[0];
      if (!transports.has(transport)) addIssue(issues, "unsupported-transport", line);
    } else if (name === "remote") {
      const [host, port, proto] = args;
      if (!validHost(host ?? "") || args.length > 3) throw new InvalidProfile(line);
      if (proto && !transports.has(proto)) addIssue(issues, "unsupported-transport", line);
      remotes.push({ host, port: port === undefined ? null : numberInRange(port, 1, 65535, line), transport: proto ?? null });
    } else if (executable.has(name) || ["compress", "comp-lzo", "secret"].includes(name)) {
      addIssue(issues, "unsafe-option", line);
    } else if (credentialFiles.has(name)) {
      if (!(name === "auth-user-pass" && args.length === 0) && args[0] !== "[inline]") {
        addIssue(issues, "external-file", line);
      }
    } else if (!passive.has(name)) {
      addIssue(issues, "unknown-option", line);
    } else if (["port", "rport"].includes(name)) {
      if (args.length !== 1) throw new InvalidProfile(line);
      numberInRange(args[0], 1, 65535, line);
    }
  }

  if (block) throw new InvalidProfile(block.line);
  const connectionBlock = blocks.some((entry) => entry.name === "connection");
  if (!client || (!remotes.length && !connectionBlock)) throw new InvalidProfile();
  for (const directive of directives) {
    if (credentialFiles.has(directive.name) && directive.args[0] === "[inline]" &&
        !seenBlocks.has(directive.name)) {
      throw new InvalidProfile(directive.line);
    }
  }
  const serverIdentity = directives.some(({ name, args }) =>
    (name === "remote-cert-tls" && args[0] === "server") ||
    (["verify-x509-name", "peer-fingerprint"].includes(name) && Boolean(args[0])));
  if (!serverIdentity) addIssue(issues, "unsupported-security");
  return { protocol: "openvpn", transport: transport ?? "udp", remotes, directives, blocks };
}

function tokenize(text: string, line: number): string[] {
  const tokens: string[] = [];
  let value = "";
  let quote = "";
  let started = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\" && quote !== "'") {
      const next = text[++index];
      if (next === undefined || !/^[\s"'\\]$/.test(next)) throw new InvalidProfile(line);
      value += next;
      started = true;
    } else if (quote) {
      if (char === quote) quote = "";
      else value += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      started = true;
    } else if (/\s/.test(char)) {
      if (started) tokens.push(value);
      value = "";
      started = false;
    } else if ((char === "#" || char === ";") && !started) {
      break;
    } else {
      value += char;
      started = true;
    }
  }

  if (quote) throw new InvalidProfile(line);
  if (started) tokens.push(value);
  return tokens;
}
