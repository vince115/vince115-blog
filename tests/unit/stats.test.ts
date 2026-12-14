import assert from "node:assert/strict";
import { after, before, test } from "node:test";

// 模組載入時就會讀環境變數，所以要先設定再 import
const originalFetch = globalThis.fetch;
before(() => {
  Object.assign(process.env, {
    NODE_ENV: "production",
    KV_REST_API_URL: "https://redis.invalid",
    KV_REST_API_TOKEN: "test",
  });
  console.error = () => {};
});
after(() => {
  globalThis.fetch = originalFetch;
});

const ping = () => new Request("https://blog.test/api/stats?sid=a&path=/", { method: "POST" });

test("Redis 連不上時仍回 200 並標示不可用", async () => {
  globalThis.fetch = async () => {
    throw new Error("down");
  };
  const { POST, GET } = await import("../../src/app/api/stats/route");
  for (const res of [await POST(ping()), await GET()]) {
    assert.equal(res.status, 200);
    assert.equal((await res.json()).available, false);
  }
});

test("Redis 沒有回應時會逾時，不會一直掛著", async () => {
  const { withTimeout } = await import("../../src/lib/analytics");
  await assert.rejects(withTimeout(new Promise(() => {}), 20), /沒有回應/);
});

test("停留時間：格式錯誤回 400，Redis 故障回 204", async () => {
  const { POST } = await import("../../src/app/api/stats/duration/route");
  const send = (body: string) =>
    POST(new Request("https://blog.test/api/stats/duration", { method: "POST", body }));
  assert.equal((await send("不是 JSON")).status, 400);
  assert.equal((await send('{"path":"x","ms":1}')).status, 400);
  assert.equal((await send('{"path":"/","ms":1500}')).status, 204);
});
