import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@modelcontextprotocol/sdk"],
  turbopack: {
    // Paksa root ke folder finance-app (hindari deteksi root ke parent monorepo)
    root: process.cwd(),
  },
  webpack: (config) => {
    config.resolve.alias["@"] = path.resolve(process.cwd(), "src");
    return config;
  },
};

export default nextConfig;
