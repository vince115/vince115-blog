import { buildConfig } from "payload";
import { postgresAdapter } from "@payloadcms/db-postgres";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { s3Storage } from "@payloadcms/storage-s3";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { siteUrl } from "./lib/seo.ts";
import { workerPg } from "./lib/worker-pg.ts";
import path from "path";
import { fileURLToPath } from "url";
import { Posts } from "./collections/Posts.ts";
import { Projects } from "./collections/Projects.ts";
import { Authors } from "./collections/Authors.ts";
import { Media } from "./collections/Media.ts";
import { Users } from "./collections/Users.ts";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

// 在 Cloudflare Workers 上執行（build 與本機腳本都是 Node.js）
const isWorker = globalThis.navigator?.userAgent === "Cloudflare-Workers";

// sharp 是原生模組，Workers 無法載入；線上後台上傳圖片時不會產生縮圖
const sharp = isWorker ? undefined : (await import("sharp")).default;

const databaseUrl = process.env.DATABASE_URL || "";
const isLocalDatabase = /@(localhost|127\.0\.0\.1)[:/]/.test(databaseUrl);

const hyperdrive = isWorker
  ? ((await getCloudflareContext({ async: true })).env as { HYPERDRIVE?: { connectionString: string } })
      .HYPERDRIVE
  : undefined;

export default buildConfig({
  sharp,
  admin: {
    user: Users.slug,
    meta: {
      titleSuffix: "- vince115 Blog CMS",
    },
    importMap: {
      baseDir: path.resolve(dirname, "app/(payload)/admin"),
    },
    components: {
      afterNavLinks: ["@/components/admin/AnalyticsNavLink#AnalyticsNavLink"],
      views: {
        login: {
          Component: "@/components/admin/CustomLogin#CustomLogin",
        },
        analytics: {
          Component: "@/components/admin/AnalyticsView#AnalyticsView",
          path: "/analytics",
        },
      },
    },
  },

  collections: [Posts, Projects, Authors, Media, Users],

  // 全域預設編輯器（Lexical，但我們主要用 textarea 存 MDX）
  editor: lexicalEditor({}),

  secret: process.env.PAYLOAD_SECRET || "please-set-payload-secret-in-env",

  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },

  // Neon PostgreSQL（使用 pooled 連線字串；Workers 上透過 Hyperdrive 連線）
  db: postgresAdapter({
    pg: hyperdrive ? workerPg : undefined,
    pool: hyperdrive
      ? {
          connectionString: hyperdrive.connectionString,
        }
      : {
          connectionString: databaseUrl,
          ssl: isLocalDatabase ? false : { rejectUnauthorized: false },
          max: 10,
        },
  }),

  // Cloudflare R2（S3 相容）
  plugins: [
    s3Storage({
      collections: {
        media: {
          prefix: "media",
          generateFileURL: ({ filename }) =>
            `${process.env.R2_PUBLIC_URL || ""}/media/${filename}`,
        },
      },
      bucket: process.env.R2_BUCKET || "vince115-blog",
      config: {
        credentials: {
          accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
          secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
        },
        region: "auto",
        forcePathStyle: true,
        endpoint: process.env.R2_ENDPOINT || "",
      },
    }),
  ],

  cors: [siteUrl],
  csrf: [siteUrl],
});
