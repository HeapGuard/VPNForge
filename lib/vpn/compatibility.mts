import type { CapabilityClaim, Firmware, RouterVariant } from "../catalog/types.ts";
import type { VpnProfile } from "./types.mts";

export const routingModes = ["profile", "full-tunnel", "split-tunnel"] as const;
export type RoutingMode = typeof routingModes[number];

const methods = ["native-file", "native-manual", "package-file", "package-manual"] as const;
type Method = typeof methods[number];
type Status = "confirmed" | "unsupported" | "unknown";

type Finding = { feature: string; status: Status; sources: CapabilityClaim[] };
type Setup = { method: Method; findings: Finding[]; status: Status };

export type Compatibility = {
  status: Status;
  reason?: "device" | "firmware" | "profile" | "method";
  findings: Finding[];
  setup?: Setup;
  otherProtocols?: VpnProfile["protocol"][];
  alternative?: { firmware: Firmware; setup: Setup };
};

function requirements(profile: VpnProfile, routing: RoutingMode): Set<string> {
  const features = new Set(["client", `routing-${routing}`]);
  if (profile.protocol === "vless") {
    features.add(`transport-${profile.transport}`);
    features.add(`security-${profile.security}`);
    if (profile.flow) features.add("flow-vision");
    for (const [option] of profile.options) {
      if (!["type", "security", "encryption", "flow", "allowInsecure"].includes(option)) {
        features.add(`option-${option.toLowerCase()}`);
      }
    }
  } else if (profile.protocol === "wireguard") {
    if (profile.peers.length > 1) features.add("multi-peer");
    const addresses = [
      ...profile.interface.addresses, ...profile.interface.dns,
      ...profile.peers.flatMap((peer) => [...peer.allowedIps, peer.endpoint ?? ""]),
    ];
    if (addresses.some((address) => address.startsWith("[") || address.split(":").length > 2)) {
      features.add("ipv6");
    }
    if (profile.interface.dns.length) features.add("dns");
    if (profile.interface.mtu !== null) features.add("mtu");
    if (profile.interface.listenPort !== null) features.add("listen-port");
    if (profile.interface.table !== null) features.add("routing-table");
    if (profile.peers.some((peer) => peer.presharedKey !== null)) features.add("preshared-key");
    if (profile.peers.some((peer) => peer.keepalive !== null)) features.add("keepalive");
  } else {
    const transports = new Set(profile.remotes.map((remote) => remote.transport ?? profile.transport));
    for (const transport of transports) features.add(`transport-${transport}`);
    if (profile.remotes.length > 1) features.add("multi-remote");
    for (const { name } of profile.directives) {
      if (!["client", "tls-client", "remote", "proto"].includes(name)) features.add(`option-${name}`);
    }
    for (const { name } of profile.blocks) features.add(`inline-${name}`);
  }
  return features;
}

function finding(feature: string, claims: CapabilityClaim[]): Finding {
  const positive = claims.some(({ status }) => status === "supported");
  const negative = claims.some(({ status }) => status === "unsupported");
  const status = positive === negative ? "unknown" : positive ? "confirmed" : "unsupported";
  return { feature, status, sources: claims };
}

function evaluate(firmware: Firmware, protocol: VpnProfile["protocol"], features: Set<string>) {
  const relevant = firmware.claims.filter((claim) => claim.protocol === protocol);
  const generic = [...features].map((feature) => finding(feature, relevant.filter(
    (claim) => claim.feature === feature && claim.setupMethod === null,
  )));
  const setups = methods.flatMap((method): Setup[] => {
    const scoped = relevant.filter((claim) => claim.setupMethod === method);
    const methodClaims = scoped.filter((claim) => claim.feature === "client");
    if (!methodClaims.length) return [];

    const findings = [finding("setup", methodClaims), ...[...features].map((feature) => finding(
      feature,
      relevant.filter((claim) => claim.feature === feature &&
        (claim.setupMethod === null || claim.setupMethod === method)),
    ))];
    const status = findings.some((item) => item.status === "unsupported") ? "unsupported"
      : findings.every((item) => item.status === "confirmed") ? "confirmed" : "unknown";
    return [{ method, findings, status }];
  });
  return { generic, setups };
}

export function checkCompatibility(
  variant: RouterVariant | undefined,
  firmwareId: string,
  profile: VpnProfile,
  routing: RoutingMode,
  exportable: boolean,
): Compatibility {
  if (!exportable) return { status: "unknown", reason: "profile", findings: [] };
  if (!variant?.revision || !variant.region) return { status: "unknown", reason: "device", findings: [] };
  const firmware = variant.firmwares.find(({ id }) => id === firmwareId);
  if (!firmware) return { status: "unknown", reason: "firmware", findings: [] };

  const features = requirements(profile, routing);
  const { generic, setups } = evaluate(firmware, profile.protocol, features);
  const confirmed = setups.find(({ status }) => status === "confirmed");
  if (confirmed) return { status: "confirmed", setup: confirmed, findings: confirmed.findings };

  const possible = setups.find(({ status }) => status === "unknown");
  const rejected = setups.find(({ status }) => status === "unsupported");
  const explicitlyUnsupported = generic.some(({ status }) => status === "unsupported");
  const alternative = variant.firmwares
    .filter(({ id }) => id !== firmwareId)
    .map((candidate) => ({
      firmware: candidate,
      setup: evaluate(candidate, profile.protocol, features).setups.find(({ status }) => status === "confirmed"),
    }))
    .find((candidate): candidate is { firmware: Firmware; setup: Setup } => candidate.setup !== undefined);

  const protocols = ["vless", "wireguard", "openvpn"] as const;
  const otherProtocols = protocols.filter((protocol) => {
    if (protocol === profile.protocol) return false;
    const client = evaluate(firmware, protocol, new Set(["client"]));
    return client.generic[0].status === "confirmed" ||
      client.setups.some((setup) => setup.status === "confirmed");
  });

  return {
    status: !possible && explicitlyUnsupported ? "unsupported" : "unknown",
    otherProtocols,
    reason: setups.length ? undefined : "method",
    findings: possible?.findings ?? rejected?.findings ?? generic,
    alternative,
  };
}

export function safeSourceUrl(value: string) {
  const url = URL.parse(value);
  return url && url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash
    ? url.href : null;
}
