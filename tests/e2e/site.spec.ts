import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { DATABASE_URL, SITE_URL } from "./env.mjs";

test("列表、分類、標籤與分頁", async ({ page }) => {
  const cards = page.locator("main a[href^='/blog/e2e-post-']");
  await page.goto("/blog");
  await expect(cards).toHaveCount(6);
  await page.getByRole("button", { name: "2", exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(cards).toHaveCount(2);

  await page.goto("/blog?category=travel");
  await expect(cards).toHaveCount(1);
  await page.goto("/blog?tag=UI%2FUX");
  await expect(cards).toHaveCount(1);
  await page.goto("/tags/next.js");
  await expect(cards).toHaveCount(7);

  // 中文與含斜線的標籤，從標籤總覽點進去
  for (const name of ["UI/UX", "互動設計"]) {
    await page.goto("/tags");
    await page.getByRole("link", { name }).click();
    await expect(page).toHaveURL(/\/tags\/.+/);
    await expect(cards).toHaveCount(1);
  }
});

test("文章頁的 SEO 資訊都用正式網址", async ({ page }) => {
  await page.goto("/blog/e2e-post-1");
  const url = `${SITE_URL}/blog/e2e-post-1`;
  await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", url);
  await expect(page.locator("meta[property='og:url']")).toHaveAttribute("content", url);
  const ld = JSON.parse((await page.locator("script[type='application/ld+json']").textContent())!);
  expect(ld).toMatchObject({ "@type": "BlogPosting", url });
  await expect(page.locator("[data-rehype-pretty-code-figure]")).toBeVisible();
});

test("草稿不公開，不存在的頁面回 404", async ({ request }) => {
  for (const path of ["/blog/e2e-draft", "/blog/nope", "/projects/nope", "/tags/nope"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  for (const path of ["/sitemap.xml", "/feed.xml", "/blog", "/api/posts?limit=100"]) {
    expect(await (await request.get(path)).text(), path).not.toContain("e2e-draft");
  }
});

test("後台與 API 不被索引，未登入不能寫入", async ({ request }) => {
  for (const path of ["/admin/login", "/api/posts"]) {
    expect((await request.get(path)).headers()["x-robots-tag"], path).toContain("noindex");
  }
  expect((await request.post("/api/posts", { data: { title: "x" } })).status()).toBe(403);
});

test("沒有統計金鑰時網站正常，計數器隱藏", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const stats = page.waitForResponse(/\/api\/stats\?/);
  await page.goto("/");
  expect(await (await stats).json()).toMatchObject({ available: false });
  await expect(page.getByLabel("visitor statistics")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("更新頁面的請求被強制終止後，下一次仍能更新", async ({ request }) => {
  const path = "/blog/e2e-post-3";
  const { preview } = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
  const revalidate = (headers = {}) =>
    request.head(path, { headers: { "x-prerender-revalidate": preview.previewModeId, ...headers } });
  expect((await revalidate()).status()).toBe(200);

  const db = new pg.Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    // 鎖住資料表，讓更新停在查詢資料庫時被終止
    await db.query("BEGIN; LOCK TABLE posts IN ACCESS EXCLUSIVE MODE");
    expect((await revalidate({ "x-e2e-kill-after": "1500" })).status()).toBe(503);
    await db.query("ROLLBACK");

    await db.query("UPDATE posts SET title = '更新後的標題' WHERE slug = 'e2e-post-3'");
    expect((await revalidate()).status()).toBe(200);
    expect(await (await request.get(path)).text()).toContain("更新後的標題");
  } finally {
    await db.end();
  }
});
