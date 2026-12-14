// 清空 E2E 資料庫、依目前的 collection 建立資料表，再放入測試資料
import pg from "pg";
import { ADMIN, DATABASE_URL, vars } from "./env.mjs";

async function main() {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  await client.end();

  // 非 production 時 Payload 會自動建立資料表
  Object.assign(process.env, vars, { NODE_ENV: "development" });
  const { getPayload } = await import("payload");
  const { default: config } = await import("../../src/payload.config");
  const payload = await getPayload({ config });

  await payload.create({ collection: "users", data: ADMIN });
  await payload.create({ collection: "authors", data: { name: "E2E", slug: "default", bio: "測試作者" } });
  const project = await payload.create({
    collection: "projects",
    data: { title: "測試專案", slug: "e2e-project", status: "published", date: "2026-01-01", content: "內容" },
  });
  for (let i = 1; i <= 8; i++) {
    await payload.create({
      collection: "posts",
      data: {
        title: `測試文章 ${i}`,
        slug: `e2e-post-${i}`,
        status: "published",
        date: `2026-01-0${i}`,
        category: i === 1 ? "travel" : "tech",
        project: i === 1 ? project.id : undefined,
        tags: i === 1 ? [{ value: "UI/UX" }, { value: "互動設計" }] : [{ value: "Next.js" }],
        content: "# 內文\n\n```ts\nconst a = 1\n```",
      },
    });
  }
  await payload.create({
    collection: "posts",
    data: { title: "機密草稿", slug: "e2e-draft", status: "draft", date: "2026-01-01", category: "tech", content: "x" },
  });
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
