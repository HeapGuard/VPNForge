import { looksLikeOpenVpn, parseOpenVpn } from "./openvpn.mts";
import { parseVless } from "./vless.mts";
import { parseWireGuard } from "./wireguard.mts";
import type { ProfileIssue, ProfileParseResult, VpnProfile } from "./types.mts";
import { InvalidProfile } from "./validation.mts";

export const maxProfileBytes = 256 * 1024;

export function parseProfile(input: string): ProfileParseResult {
  if (input.length > maxProfileBytes || new TextEncoder().encode(input).byteLength > maxProfileBytes) {
    return { ok: false, code: "too-large" };
  }
  const text = input.replace(/^\uFEFF/, "");
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, code: "empty" };
  const lines = text.split(/\r\n|\n|\r/);
  const invalid = lines.findIndex((line) => /[^\P{Cc}\t]/u.test(line));
  if (invalid !== -1) return { ok: false, code: "invalid-profile", line: invalid + 1 };

  const firstDirective = lines.find((line) => line.trim() && !line.trimStart().startsWith("#"));
  const issues: ProfileIssue[] = [];
  let profile: VpnProfile;
  try {
    if (/^vless:\/\//i.test(trimmed)) profile = parseVless(trimmed, issues);
    else if (/^\[interface\]\s*(?:#.*)?$/i.test(firstDirective?.trim() ?? "")) profile = parseWireGuard(lines, issues);
    else if (looksLikeOpenVpn(lines)) profile = parseOpenVpn(lines, issues);
    else return { ok: false, code: "unsupported-format" };
  } catch (error) {
    if (error instanceof InvalidProfile) {
      return { ok: false, code: "invalid-profile", ...(error.line === undefined ? {} : { line: error.line }) };
    }
    throw error;
  }

  return { ok: true, profile, issues, canExport: issues.length === 0 };
}
