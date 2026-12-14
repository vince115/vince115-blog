// 啟動 E2E 環境：假的 R2 → 建測試資料 → 打包 → 用 Workers 執行環境跑網站
import { execFileSync, spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { DATABASE_URL, S3_URL, SITE_URL, vars } from "./env.mjs";

const objects = new Map();
createServer((req, res) => {
  const key = new URL(req.url, S3_URL).pathname;
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    if (req.method === "PUT") {
      objects.set(key, req.headers["content-type"] ?? "application/octet-stream");
      return res.writeHead(200, { etag: '"e2e"' }).end();
    }
    if (req.method === "DELETE") {
      objects.delete(key);
      return res.writeHead(204).end();
    }
    const type = objects.get(key);
    return type ? res.writeHead(200, { "content-type": type }).end() : res.writeHead(404).end();
  });
}).listen(new URL(S3_URL).port);

const env = {
  ...process.env,
  ...vars,
  SITE_URL,
  KV_REST_API_URL: "",
  KV_REST_API_TOKEN: "",
  WRANGLER_SEND_METRICS: "false",
  CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: DATABASE_URL,
};
const run = (command, args) => execFileSync(command, args, { env, stdio: "inherit" });

run("pnpm", ["exec", "tsx", "tests/e2e/seed.ts"]);
if (!process.env.E2E_SKIP_BUILD) run("pnpm", ["cf:build"]);

// 用 --env-file 取代 .dev.vars，避免讀到開發者放在本機的正式金鑰
const file = "tests/e2e/.vars";
writeFileSync(file, Object.entries(vars).map(([k, v]) => `${k}="${v}"`).join("\n") + "\n");
const server = spawn(
  "pnpm",
  ["exec", "opennextjs-cloudflare", "preview", "--", "--port", new URL(SITE_URL).port, "--env-file", file],
  { env, stdio: "inherit" }
);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
