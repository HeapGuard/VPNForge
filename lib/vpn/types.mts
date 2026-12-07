export type ProfileIssueCode =
  | "unknown-option"
  | "duplicate-option"
  | "unsupported-transport"
  | "unsupported-security"
  | "unsafe-option"
  | "external-file"
  | "unsupported-block"
  | "unsupported-authentication";

export type ProfileIssue = { code: ProfileIssueCode; line?: number };
export type ProfileEntry = { name: string; value: string; line: number };

export type VlessProfile = {
  protocol: "vless";
  endpoint: { host: string; port: number };
  id: string;
  label: string;
  transport: string;
  security: string;
  flow: string | null;
  options: [string, string][];
};

export type WireGuardProfile = {
  protocol: "wireguard";
  interface: {
    addresses: string[];
    dns: string[];
    privateKey: string;
    listenPort: number | null;
    mtu: number | null;
    table: string | null;
    options: ProfileEntry[];
  };
  peers: {
    publicKey: string;
    presharedKey: string | null;
    allowedIps: string[];
    endpoint: string | null;
    keepalive: number | null;
    options: ProfileEntry[];
  }[];
};

export type OpenVpnProfile = {
  protocol: "openvpn";
  transport: string;
  remotes: { host: string; port: number | null; transport: string | null }[];
  directives: { name: string; args: string[]; line: number }[];
  blocks: ProfileEntry[];
};

export type VpnProfile = VlessProfile | WireGuardProfile | OpenVpnProfile;

export type ProfileParseResult =
  | { ok: true; profile: VpnProfile; issues: ProfileIssue[]; canExport: boolean }
  | { ok: false; code: "empty" | "too-large" | "unsupported-format" | "invalid-profile"; line?: number };
