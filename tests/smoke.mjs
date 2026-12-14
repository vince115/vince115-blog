// 正式站冒煙測試：只讀取，不寫入任何資料。用法：pnpm test:smoke [網址]
const site = (process.argv[2] || "https://blog.vince115.workers.dev").replace(/\/+$/, "");
const OLD_HOSTS = /vince115-blog\.vercel\.app|vince115-blog\.vince115\.workers\.dev|vince115\.github\.io|https?:\/\/example\.com/;
const failures = [];
let checks = 0;
const check = (ok, message) => {
  checks++;
  if (!ok) failures.push(message);
};
const get = (path, init) => fetch(path.startsWith("http") ? path : site + path, { redirect: "manual", ...init });
const attr = (html, tag, name) => {
  const element = html.match(tag)?.[0] ?? "";
  return element.match(new RegExp(`${name}="([^"]*)"`))?.[1];
};

const locs = [...(await (await get("/sitemap.xml")).text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
check(locs.length > 0, "sitemap 沒有任何網址");

const same = (a, b) => a !== undefined && new URL(a, site).href === new URL(b).href;
const queue = [...locs, `${site}/tags`];
const images = new Set();
const tags = new Set();
await Promise.all(
  Array.from({ length: 5 }, async () => {
    for (let url; (url = queue.shift()); ) {
      check(url.startsWith(site), `${url} 不是正式網址`);
      const res = await get(url);
      const html = await res.text();
      check(res.status === 200, `${url} 回 ${res.status}`);
      const canonical = attr(html, /<link rel="canonical"[^>]*>/, "href");
      check(same(canonical, url), `${url} canonical 是 ${canonical}`);
      const head = html.slice(0, html.indexOf("</head>"));
      check(!OLD_HOSTS.test(head), `${url} 的 head 有舊網址`);
      check(!/name="robots"[^>]*noindex/.test(head), `${url} 被設成 noindex`);
      if (url.includes("/blog/")) {
        check(same(attr(html, /<meta property="og:url"[^>]*>/, "content"), url), `${url} og:url 不符`);
        const ld = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1];
        check(ld && same(JSON.parse(ld).url, url), `${url} JSON-LD 不符`);
      }
      const image = attr(html, /<meta property="og:image"[^>]*>/, "content");
      if (image) images.add(image.replaceAll("&amp;", "&"));
      for (const [, tag] of html.matchAll(/href="(\/tags\/[^"]+)"/g)) tags.add(tag);
    }
  })
);
for (const image of images) check((await get(image, { method: "HEAD" })).status === 200, `封面圖讀不到：${image}`);
for (const tag of tags) check((await get(tag)).status === 200, `標籤頁讀不到：${tag}`);

const feed = await (await get("/feed.xml")).text();
const links = [...feed.matchAll(/<link>(.*?)<\/link>/g)].map((m) => m[1]);
check(links.length > 1 && links.every((link) => link.startsWith(site)), "RSS 連結不是正式網址");
check((await (await get("/robots.txt")).text()).includes(`${site}/sitemap.xml`), "robots.txt 的 sitemap 不符");

for (const path of ["/blog?page=2", "/blog?category=tech", "/projects", "/api/posts?limit=1"]) {
  check((await get(path)).status === 200, `${path} 讀不到`);
}
for (const path of ["/nope", "/blog/nope"]) check((await get(path)).status === 404, `${path} 應該是 404`);
for (const path of ["/admin/login", "/api/posts"]) {
  check((await get(path)).headers.get("x-robots-tag")?.includes("noindex"), `${path} 沒有 noindex`);
}
check((await get("/api/users")).status === 403, "/api/users 沒有擋住未登入的人");
const write = await get("/api/posts", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
check(write.status === 403, "未登入竟然可以呼叫新增文章");
check((await get("/api/stats")).status === 200, "統計 API 應該永遠回 200");

console.log(`${site}：${locs.length} 個 sitemap 頁面、${tags.size} 個標籤頁、${images.size} 張封面圖，共 ${checks} 項檢查`);
for (const failure of failures) console.error(`✘ ${failure}`);
console.log(failures.length ? `失敗 ${failures.length} 項` : "全部通過");
process.exitCode = failures.length ? 1 : 0;
