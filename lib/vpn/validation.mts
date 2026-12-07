import type { ProfileIssue, ProfileIssueCode } from "./types.mts";

export class InvalidProfile extends Error {
  readonly line?: number;

  constructor(line?: number) {
    super("Invalid VPN profile");
    this.line = line;
  }
}

export function addIssue(issues: ProfileIssue[], code: ProfileIssueCode, line?: number) {
  issues.push({ code, ...(line === undefined ? {} : { line }) });
}

export function numberInRange(value: string, minimum: number, maximum: number, line?: number) {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < minimum || number > maximum) {
    throw new InvalidProfile(line);
  }
  return number;
}

export function validHost(value: string) {
  if (!value || value.length > 253) return false;
  if (value.includes(":")) {
    const address = value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1) : value;
    return /^[\da-f:.]+$/i.test(address) && URL.canParse(`http://[${address}]/`);
  }
  if (/^[\d.]+$/.test(value)) {
    const octets = value.split(".");
    return octets.length === 4 && octets.every((octet) => /^(0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255);
  }
  return value.replace(/\.$/, "").split(".").every((label) =>
    /^[\da-z](?:[\da-z-]{0,61}[\da-z])?$/i.test(label));
}

export function validNetwork(value: string, requirePrefix: boolean) {
  const [host, prefix, ...extra] = value.split("/");
  if (!validHost(host) || host.startsWith("[") || !/^[\da-f:.]+$/i.test(host) ||
      (!host.includes(":") && !/^[\d.]+$/.test(host)) || extra.length) return false;
  const max = host.includes(":") ? 128 : 32;
  return prefix === undefined ? !requirePrefix : /^\d{1,3}$/.test(prefix) && Number(prefix) <= max;
}
