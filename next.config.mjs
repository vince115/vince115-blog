import { fileURLToPath } from "node:url";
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
  // rehype-pretty-code 會引用完整的 shiki，換成只有常用語言的版本（原因見 lib/highlighter.ts）
  // Next 預設不打包 shiki，要先列在 transpilePackages，替換才會生效
  transpilePackages: ["shiki"],
  webpack: (config) => {
    config.resolve.alias["shiki$"] = fileURLToPath(new URL("./src/lib/highlighter.ts", import.meta.url));
    return config;
  },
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
