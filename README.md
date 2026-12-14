# vince115 Blog

Next.js 15 + Payload CMS 3 部落格，跑在 Cloudflare Workers。

正式網址：<https://blog.vince115.workers.dev>

## 本機開發

```bash
pnpm install
cp .env.example .env.local   # 填入資料庫與 R2 設定
pnpm dev
```

開發伺服器會連到 `.env.local` 裡的資料庫。如果那是正式資料庫，在後台的修改會直接上線；Payload 在開發模式下也會自動調整資料表，修改 collection 欄位前請先換成測試資料庫。

## 檢查

| 指令 | 內容 |
| --- | --- |
| `pnpm typecheck` / `pnpm lint` / `pnpm test` | 型別、Lint、單元測試 |
| `pnpm test:e2e` | 打包後用 Workers 執行環境測試，含後台新增、修改、上傳、刪除 |
| `pnpm test:smoke` | 檢查正式站，只讀取 |

E2E 需要一個可清空的本機 Postgres，預設 `postgresql://e2e:e2e@localhost:5432/blog_e2e`，可用 `E2E_DATABASE_URL` 指定。為了保護資料，只接受 localhost。

部署、環境變數、轉址與復原方式見 [docs/deployment.md](docs/deployment.md)，訪客統計方案比較見 [docs/analytics-options.md](docs/analytics-options.md)。
