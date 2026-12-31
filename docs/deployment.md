# 部署與維運

## 架構

| 項目 | 資源 | 說明 |
| --- | --- | --- |
| 網站 | Worker `blog` | `wrangler.jsonc`，網址 `blog.vince115.workers.dev` |
| 舊網址轉址 | Worker `vince115-blog` | `workers/redirect/`，只回 301/308 |
| 資料庫 | Neon Postgres，經 Hyperdrive `vince115-blog` | 綁定 `HYPERDRIVE` |
| 圖片 | R2 `vince115-blog` | 透過 S3 API 存取（`R2_*` 環境變數） |
| 頁面快取 | R2 `vince115-blog-opennext-cache` | 綁定 `NEXT_INC_CACHE_R2_BUCKET`，可重建，不是正式資料 |
| 快取更新佇列 | Durable Object `DOQueueHandler` | 綁定 `NEXT_CACHE_DO_QUEUE` |
| 訪客統計 | Upstash Redis（選填） | 沒有設定時網站照常運作 |

沒有使用 D1 與 Workers KV。`KV_REST_API_*` 這個名稱來自 Upstash，和 Workers KV 無關。

## 環境變數

正式環境的密鑰放在 Worker `blog`，用 `npx wrangler secret put <名稱>` 設定，用 `npx wrangler secret list` 查看名稱（不會顯示內容）。

| 名稱 | 必要 | 用途 |
| --- | --- | --- |
| `PAYLOAD_SECRET` | 是 | 登入 token 簽章。更換後所有人要重新登入 |
| `R2_ENDPOINT`、`R2_BUCKET`、`R2_PUBLIC_URL` | 是 | 圖片儲存位置與公開網址 |
| `R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY` | 是 | 上傳與刪除圖片 |
| `KV_REST_API_URL`、`KV_REST_API_TOKEN` | 否 | 訪客統計。缺少時計數器會隱藏，後台顯示未設定 |
| `NEXT_PUBLIC_SITE_URL` | 打包時 | 所有絕對網址的來源，由 `cf:build` 固定，不需要另外設定 |
| `DATABASE_URL` | 只在本機與打包時 | 正式站改用 Hyperdrive。更換資料庫密碼時要更新 Hyperdrive：`npx wrangler hyperdrive update` |

打包工具會把 `.env*` 的內容寫進產物，`scripts/strip-worker-env.mjs` 會移除其中所有非 `NEXT_PUBLIC_` 的值。請一律使用 `pnpm cf:build` 或 `pnpm cf:deploy`，不要直接執行 `opennextjs-cloudflare deploy`。

`scripts/scope-worker-promises.mjs` 會修改打包後的 Next 與 Payload，讓進行中的 promise 只在同一個請求內共用。升級這兩個套件後如果打包失敗並顯示「程式碼有變」，要更新腳本裡的比對規則。

## 部署

CI 只做檢查，不部署，所以不需要把 Cloudflare 金鑰放到 GitHub。

1. PR 合併到 `main`，確認 CI 通過。
2. 在乾淨的 `main` 上部署，並標上 commit：

   ```bash
   git switch main && git pull && git status --short   # 應該沒有輸出
   pnpm install --frozen-lockfile
   pnpm cf:deploy --tag "$(git rev-parse --short HEAD)"
   pnpm test:smoke
   ```

3. 查看線上版本對應的 commit：`npx wrangler versions list`（看 Tag）。

`vercel.json` 已停用 Vercel 的自動部署，避免產生第二份相同內容的網站。

### 部署出現「Script startup exceeded CPU time limit」

Worker 啟動時要在 1 秒內解析完所有程式碼，產物太大就會被 Cloudflare 拒絕（線上版本不受影響）。2026-12-14 發生過一次，原因是打包了 Shiki 的全部語言。目前啟動約 0.4 到 0.6 秒。

- 先確認啟動時間而不上線：`pnpm cf:build && npx wrangler versions upload`
- 找出佔空間的套件：查看 `.open-next/server-functions/default/handler.mjs.meta.json`
- 新增程式碼上色語言時，只在 `src/lib/highlighter.ts` 加需要的那幾種

### 後台改了內容，線上卻沒更新

文章與專案頁在有人瀏覽時於背景重新產生，最快約 60 秒後生效。用 `npx wrangler tail blog --format json` 查看 `HEAD` 請求：

- `This promise was created by a request that has since ended`：前一個請求被終止後留下的 promise 卡住後續更新。2026-12-21 修正，見 `scripts/scope-worker-promises.mjs`。
- `exceededCpu`：重新產生一頁約需 70 到 470 ms CPU，超過方案上限時會被終止。系統會自動重試；如果經常發生，需要提高 CPU 上限（升級方案）或減少頁面的運算量。

### 資料表變更

正式站不會自動修改資料表。修改 collection 欄位時，先用 `pnpm payload migrate:create` 產生 migration，在測試資料庫驗證，並在部署**之前**對正式資料庫執行 `pnpm payload migrate`。執行前先在 Neon 建立一個 branch 當備份。

## 舊網址轉址

| 舊網址 | 方式 | 限制 |
| --- | --- | --- |
| `vince115-blog.vince115.workers.dev` | HTTP 301（GET、HEAD）或 308，保留路徑與查詢字串 | `#片段` 不會送到伺服器，由瀏覽器自動帶過去 |
| `vince115.github.io` | 靜態頁面用 JavaScript 轉址，保留路徑、查詢字串與片段 | GitHub Pages 無法回 301。首頁回 200、其他路徑回 404，再由瀏覽器轉址 |
| `vince115-blog.vercel.app` | 無 | Vercel 已停用該專案（402），無法轉址 |

修改後用 `pnpm cf:deploy:redirect` 部署。`vince115-blog` 這個 Worker 不可刪除，刪除後舊網址會失效。

## 復原（rollback）

### 網站

```bash
npx wrangler versions list            # 找到上一個正常版本
npx wrangler rollback <version-id> -m "原因"
pnpm test:smoke
```

幾秒內生效，不需要重新打包。復原只影響程式，**不會**還原資料庫、圖片與密鑰。復原後在 `main` 用 `git revert` 還原同一個 commit，避免下次部署又把問題帶上線。

每次打包的頁面快取各自獨立，不需要清除。

### 轉址 Worker

```bash
npx wrangler versions list --config workers/redirect/wrangler.jsonc
npx wrangler rollback <version-id> --config workers/redirect/wrangler.jsonc -m "原因"
```

瀏覽器會快取 301 最多一天。

### 資料庫與圖片

- 資料庫：在 Neon Console 用 Restore 還原到指定時間點（可還原的時間長短依方案而定）。
- 圖片：R2 沒有版本紀錄，後台刪除後無法復原。

## 已知限制

- Workers 不能執行 `sharp`，所以在正式後台上傳圖片只會存原圖，不會產生縮圖。前台使用原圖，不受影響。大圖請先縮小再上傳。
- `/_next/image` 同樣直接回傳原圖，不會縮放。
