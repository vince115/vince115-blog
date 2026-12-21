// Next 與 Payload 會把「進行中的 promise」放在全域，讓不同請求共用。
// 在 Workers 上，如果建立它的請求被強制終止（例如超過 CPU 上限），promise 就永遠不會完成，
// 之後等待它的請求全部回 500，頁面不再更新。這裡改成只在同一個請求內共用。
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const id = "[\\w$]+";

// 附加在檔案最後；function 宣告會提升，前面的程式可以直接使用
const helper = `
function __requestScopedMap() {
  const maps = new WeakMap(), shared = new Map();
  const current = () => {
    const ctx = globalThis[Symbol.for("__cloudflare-context__")]?.ctx;
    if (!ctx) return shared;
    if (!maps.has(ctx)) maps.set(ctx, new Map());
    return maps.get(ctx);
  };
  return { get: (k) => current().get(k), set: (k, v) => current().set(k, v), delete: (k) => current().delete(k) };
}
function __requestScopedInit(cached, init) {
  const pending = (__requestScopedInit.pending ??= __requestScopedMap());
  if (!pending.get(cached)) pending.set(cached, init());
  return pending.get(cached);
}
`;

export function scopePromises(source) {
  if (source.includes("function __requestScopedMap(")) return source;

  // Next 的 Batcher：同一頁的更新共用一個 promise
  let batchers = 0;
  let result = source.replace(
    new RegExp(`(this\\.cacheKeyFn=${id},this\\.schedulerFn=${id},this\\.pending=)new Map\\b(?:\\(\\))?`, "g"),
    (_, head) => (batchers++, `${head}__requestScopedMap()`)
  );

  // Payload 的 getPayload：所有請求共用一個初始化 promise
  let inits = 0;
  result = result.replace(
    new RegExp(`(${id})\\.promise\\|\\|\\(\\1\\.promise=(new ${id}\\(?\\)?\\.init\\(${id}\\))\\),\\1\\.payload=await \\1\\.promise`, "g"),
    (_, cached, init) => (inits++, `${cached}.payload=await __requestScopedInit(${cached},()=>${init})`)
  );

  const expected = source.split("this.schedulerFn=").length - 1;
  if (!batchers || batchers !== expected || !inits) {
    throw new Error(`Next 或 Payload 的程式碼有變（Batcher ${batchers}/${expected}、getPayload ${inits}），停止部署`);
  }
  return result + helper;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = ".open-next/server-functions/default/handler.mjs";
  writeFileSync(file, scopePromises(readFileSync(file, "utf8")));
  console.log("已將 Next 與 Payload 進行中的 promise 限制在單一請求內");
}
