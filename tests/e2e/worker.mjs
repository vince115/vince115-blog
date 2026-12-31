// E2E 專用入口：可以模擬「請求執行到一半被 Cloudflare 強制終止」（例如超過 CPU 上限）
import worker from "../../.open-next/worker.js";
export * from "../../.open-next/worker.js";

export default {
  async fetch(request, env, ctx) {
    const ms = Number(request.headers.get("x-e2e-kill-after"));
    if (!ms) return worker.fetch(request, env, ctx);
    // 不等 worker 完成就回應，也不讓它用 waitUntil 續命：請求結束後，未完成的工作會直接消失
    const killed = { waitUntil() {}, passThroughOnException() {}, props: {} };
    worker.fetch(request, env, killed).catch(() => {});
    await new Promise((done) => setTimeout(done, ms));
    return new Response("killed", { status: 503 });
  },
};
