import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const name = (path: string) => readFileSync(path, "utf8").match(/^\s*"name":\s*"([^"]+)"/m)?.[1];
const pkg = JSON.parse(readFileSync("package.json", "utf8"));

test("網站只會部署到 blog，舊名稱只放轉址", () => {
  assert.equal(name("wrangler.jsonc"), "blog");
  assert.equal(name("workers/redirect/wrangler.jsonc"), "vince115-blog");
  assert.match(readFileSync("workers/redirect/wrangler.jsonc", "utf8"), /"main": "index\.mjs"/);
  assert.match(pkg.scripts["cf:build"], /https:\/\/blog\.vince115\.workers\.dev/);
});
