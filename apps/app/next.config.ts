import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  transpilePackages: ["@edital/config", "@edital/banco"],
};

export default config;
