export type RouterSummary = {
  id: string;
  manufacturer: string;
  model: string;
};

export type Firmware = {
  id: string;
  family: string;
  version: string;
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
