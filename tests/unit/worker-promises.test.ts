import assert from "node:assert/strict";
import { test } from "node:test";
import { scopePromises } from "../../scripts/scope-worker-promises.mjs";

const source = `
class B{constructor(a,b){this.cacheKeyFn=a,this.schedulerFn=b,this.pending=new Map}}
async function load(c,o){return c.payload||(c.promise||(c.promise=new P().init(o)),c.payload=await c.promise),c.payload}
`;
const context = Symbol.for("__cloudflare-context__");

test("進行中的 promise 不會跨請求共用", async () => {
  let inits = 0;
  class P {
    init() {
      // 第一次初始化永遠不會完成，模擬請求被終止
      return ++inits === 1 ? new Promise(() => {}) : Promise.resolve("ready");
    }
  }
  const { B, load } = new Function("P", `${scopePromises(source)}; return { B, load }`)(P);
  const global = globalThis as Record<symbol, unknown>;
  const batcher = new B();
  const cached = {};
  try {
    global[context] = { ctx: {} };
    batcher.pending.set("/a", "stuck");
    void load(cached);
    void load(cached);
    assert.equal(batcher.pending.get("/a"), "stuck");
    assert.equal(inits, 1, "同一個請求內只初始化一次");

    global[context] = { ctx: {} };
    assert.equal(batcher.pending.get("/a"), undefined);
    assert.equal(await load(cached), "ready");
  } finally {
    delete global[context];
  }
});

test("找不到要修改的程式碼時停止打包，重複執行不會改壞", () => {
  assert.throws(() => scopePromises("nothing"), /停止部署/);
  assert.equal(scopePromises(scopePromises(source)), scopePromises(source));
});
