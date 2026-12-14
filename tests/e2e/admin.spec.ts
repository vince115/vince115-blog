import { createHash, createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ADMIN, S3_URL, SITE_URL, vars } from "./env.mjs";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

// 瀏覽器會自動帶 Origin；Payload 用它防止其他網站冒用登入狀態（CSRF）
test.use({ extraHTTPHeaders: { origin: SITE_URL } });

test("登入、寫文章、修改、上傳圖片、刪除", async ({ page }) => {
  // 密碼錯誤
  await page.goto("/admin/login");
  await page.locator("#login-email").fill(ADMIN.email);
  await page.locator("#login-password").fill("wrong");
  await page.locator("button[type=submit]").click();
  await expect(page.getByText(/incorrect|錯誤/)).toBeVisible();

  // 登入
  await page.locator("#login-password").fill(ADMIN.password);
  await page.locator("button[type=submit]").click();
  await expect(page).toHaveURL(/\/admin\/?$/);

  // 登入 token 必須是用測試密鑰簽的，否則代表伺服器載入了別的設定（可能是正式 R2），立刻停止
  const token = (await page.context().cookies()).find((c) => c.name === "payload-token")!.value;
  const [head, body, signature] = token.split(".");
  const secret = createHash("sha256").update(vars.PAYLOAD_SECRET).digest("hex").slice(0, 32);
  expect(createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url"), "伺服器不是用 E2E 密鑰").toBe(signature);

  await page.goto("/admin/analytics");
  await expect(page.getByRole("heading", { name: "訪客數據" })).toBeVisible();

  // 從後台介面新增文章
  await page.goto("/admin/collections/posts/create");
  await page.locator("#field-title").fill("E2E 新文章");
  await page.locator("#field-slug").fill("e2e-created");
  await page.locator("textarea").last().fill("第一版內容");
  const created = page.waitForResponse((r) => r.url().includes("/api/posts") && r.request().method() === "POST");
  await page.locator("#action-save").click();
  const { doc } = await (await created).json();
  expect(doc).toMatchObject({ slug: "e2e-created", status: "draft" });

  // 以下用同一個登入狀態呼叫後台使用的 API
  const api = page.request;
  expect((await api.get("/blog/e2e-created")).status()).toBe(404);

  const upload = await api.post("/api/media", {
    multipart: { _payload: JSON.stringify({ alt: "測試圖" }), file: { name: "e2e.png", mimeType: "image/png", buffer: png } },
  });
  expect(upload.status(), await upload.text()).toBe(201);
  const media = (await upload.json()).doc;
  expect(media.url.startsWith(S3_URL), media.url).toBe(true);
  expect((await api.get(media.url)).status()).toBe(200);

  const updated = await api.patch(`/api/posts/${doc.id}`, {
    data: { title: "E2E 修改後", content: "第二版內容", status: "published", cover: media.id, slug: "e2e-published" },
  });
  expect(updated.status(), await updated.text()).toBe(200);
  await page.goto("/blog/e2e-published");
  await expect(page.getByRole("heading", { name: "E2E 修改後" })).toBeVisible();
  await expect(page.getByText("第二版內容")).toBeVisible();

  // 其他網站送來的請求即使帶著登入 cookie 也要擋下
  const forged = await api.delete(`/api/posts/${doc.id}`, { headers: { origin: "https://evil.test" } });
  expect(forged.status()).toBe(403);

  // 刪除
  expect((await api.delete(`/api/posts/${doc.id}`)).status()).toBe(200);
  expect((await api.delete(`/api/media/${media.id}`)).status()).toBe(200);
  expect((await api.get(media.url)).status()).toBe(404);
  expect((await api.get(`/api/posts/${doc.id}`)).status()).toBe(404);
});
