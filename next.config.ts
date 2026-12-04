import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // the dev "N" badge sits bottom-left, on top of the sidebar collapse button
  devIndicators: false,
  // dev only: lets a phone on the same WiFi load the app from this PC
  allowedDevOrigins: ["192.168.0.125"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
