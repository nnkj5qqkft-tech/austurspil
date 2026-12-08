import path from "node:path";
import type { NextConfig } from "next";

// Krillion is a fully static site: all data lives in the browser (PGlite in IndexedDB).
// NEXT_PUBLIC_BASE_PATH sets the sub-path it's served from, e.g. /austurspil/krillion on GitHub Pages.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  basePath: basePath || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: {
    // This app lives inside a repo that has its own lockfile and PostCSS config; pin the root here.
    root: path.resolve(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
