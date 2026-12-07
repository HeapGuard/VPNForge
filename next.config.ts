import type { NextConfig } from "next";

const config: NextConfig = process.env.VPNFORGE_STANDALONE === "1"
  ? { output: "standalone", distDir: ".next-staging" }
  : {};

export default config;
