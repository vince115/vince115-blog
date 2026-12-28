# 內容管理腳本

透過 Payload Local API 直接建立文章、專案與媒體，讀取 `.env.local` 的資料庫與 R2 設定。請在專案根目錄執行。

| 指令 | 用途 | 參數 |
| --- | --- | --- |
| `npm run content:post -- spec.json` | 建立文章（可一併上傳封面與內文圖片） | 欄位見 `create-draft.ts` 開頭註解 |
| `npm run content:project -- spec.json` | 建立專案 | 欄位見 `create-project.ts` 開頭註解 |
| `npm run content:covers -- covers.json` | 批次更換專案封面 | `[{ slug, path, alt }` 或 `{ slug, mediaId }]` |
| `npm run content:media -- <圖片路徑> <alt>` | 只上傳一張圖片，回傳媒體 id 與網址 | |

slug 已存在時，`content:post` 與 `content:project` 會直接報錯，不會覆蓋。

- `status` 沒填時一律建立**草稿**，要公開請明確寫 `"status": "published"`。
- `/api/media` 對外公開。還沒公開的作品不要先上傳封面或截圖，封面可以省略，發布時再補。
- 連正式資料庫執行時請加上 `NODE_ENV=production`，否則 Payload 會在啟動時自動同步資料表結構。
