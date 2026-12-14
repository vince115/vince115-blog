// 舊網址 vince115-blog.vince115.workers.dev 的轉址 Worker
// 301：保留路徑與查詢字串。#片段不會送到伺服器，瀏覽器會自動帶到新網址。
export const TARGET = "https://blog.vince115.workers.dev";

export default {
  fetch(request) {
    const { pathname, search } = new URL(request.url);
    // 直接接字串而不是 new URL(pathname, TARGET)，避免 //evil.com 這種路徑被當成別的網站
    const location = `${TARGET}${pathname}${search}`;
    // GET、HEAD 用 301；其他方法用 308，避免 POST 被改成 GET
    const status = ["GET", "HEAD"].includes(request.method) ? 301 : 308;
    return new Response(null, {
      status,
      headers: { location, "cache-control": "public, max-age=86400" },
    });
  },
};

// 這個 Worker 以前部署過整個網站，Cloudflare 要求保留當時的 Durable Object 類別；沒有人會呼叫它
export class DOQueueHandler {}
