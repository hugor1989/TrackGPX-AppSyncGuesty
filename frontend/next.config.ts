import type { NextConfig } from "next";

const apiInternalUrl = process.env.API_INTERNAL_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // El panel es una app privada: la sesión se valida en el navegador, así que las
    // pantallas no pueden ser "instantáneas". Solo se valida donde se pida con `instant`.
    instantInsights: {
      validationLevel: "manual-warning",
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
  // El navegador llama a /api/* en el mismo origen y Next lo reenvía a Laravel.
  // Así no hace falta configurar CORS.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiInternalUrl}/api/:path*`,
      },
      {
        source: "/sanctum/:path*",
        destination: `${apiInternalUrl}/sanctum/:path*`,
      },
    ];
  },
};

export default nextConfig;
