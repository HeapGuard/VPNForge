export type RouterSummary = {
  id: string;
  manufacturer: string;
  model: string;
};

export type CapabilityClaim = {
  protocol: string;
  feature: string;
  setupMethod: string | null;
  status: "supported" | "unsupported" | "unknown";
  evidence: "manufacturer" | "community" | "hardware_test";
  checkedOn: string;
  sourceTitle: string;
  sourceUrl: string;
};

export type Firmware = {
  id: string;
  family: string;
  version: string;
  claims: CapabilityClaim[];
};

export type RouterVariant = {
  id: string;
  revision: string | null;
  region: string | null;
  firmwares: Firmware[];
};

export type RouterDetails = RouterSummary & {
  variants: RouterVariant[];
};
