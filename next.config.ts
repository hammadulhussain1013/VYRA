import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Production hardening: deployed visitors get minified bundles only.
  // No browser source maps, so DevTools cannot map bundles back to source.
  productionBrowserSourceMaps: false,
  // Do not advertise the framework in response headers.
  poweredByHeader: false,
  reactStrictMode: true,
  compiler: {
    // Strip console calls from production output, keep errors visible.
    removeConsole: {
      exclude: ["error"],
    },
  },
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
