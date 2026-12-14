import { withPayload } from "@payloadcms/next/withPayload";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  // 這些套件有 Cloudflare Workers 專用的版本，不能先打包
  serverExternalPackages: ["jose", "pg-cloudflare"],
  // 後台與 API 不該出現在搜尋結果
  headers: async () =>
    ["/admin", "/admin/:path*", "/api/:path*"].map((source) => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    })),
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.r2.dev",
        pathname: "/media/**",
      },
    ],
  },
};

export default withPayload(nextConfig, {
  configPath: "./src/payload.config.ts",
});
