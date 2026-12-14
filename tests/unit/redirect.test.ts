import assert from "node:assert/strict";
import { test } from "node:test";
import worker, { TARGET } from "../../workers/redirect/index.mjs";

const old = "https://vince115-blog.vince115.workers.dev";
const go = (path: string, method = "GET") => worker.fetch(new Request(old + path, { method }));

test("保留路徑與查詢字串", () => {
  const res = go("/blog/%E4%B8%AD%E6%96%87?page=2&tag=UI%2FUX");
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("location"), `${TARGET}/blog/%E4%B8%AD%E6%96%87?page=2&tag=UI%2FUX`);
});

test("非 GET 用 308 保留方法", () => assert.equal(go("/api/stats", "POST").status, 308));

test("不會被導到其他網站，也不會轉回自己", () => {
  for (const path of ["//evil.com/x", "/\\evil.com", "/@evil.com", "/"]) {
    assert.equal(new URL(go(path).headers.get("location")!).origin, TARGET);
  }
  assert.notEqual(new URL(old).origin, TARGET);
});
