// E2E 專用設定：一次性的本機資料庫與假的 R2，絕不連到正式資料
export const DATABASE_URL =
  process.env.E2E_DATABASE_URL || "postgresql://e2e:e2e@localhost:5432/blog_e2e";
if (!["localhost", "127.0.0.1"].includes(new URL(DATABASE_URL).hostname)) {
  throw new Error("E2E 只能使用本機資料庫，因為會先清空所有資料表");
}

export const SITE_URL = "http://localhost:8799";
// 用 IP：Linux 上的 Workers 執行環境解析不了 localhost
export const S3_URL = "http://127.0.0.1:9100";
export const ADMIN = { email: "e2e@example.test", password: "e2e-only-password" };

export const vars = {
  DATABASE_URL,
  PAYLOAD_SECRET: "e2e-only-secret",
  R2_ENDPOINT: S3_URL,
  R2_BUCKET: "e2e",
  R2_PUBLIC_URL: `${S3_URL}/e2e`,
  R2_ACCESS_KEY_ID: "e2e",
  R2_SECRET_ACCESS_KEY: "e2e",
};
