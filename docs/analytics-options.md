# 訪客統計方案比較

2026-12-14 整理。目前維持 Upstash Redis，沒有更換服務。

| | 現有方案：Upstash Redis | Cloudflare Web Analytics | Workers Analytics Engine |
| --- | --- | --- | --- |
| 費用 | 免費額度每月 50 萬個指令，超過每 10 萬個 US$0.20 | 免費 | Workers Paid 每月含 1,000 萬筆寫入、100 萬次查詢；目前尚未開始計費 |
| 資料保留 | 每日數據 120 天（程式設定），總造訪數永久 | 官方限制頁沒有列出 | 3 個月 |
| 瀏覽量、來源、國家、裝置 | 有 | 有 | 要自己寫入 |
| 停留時間 | 有 | 沒有 | 要自己寫入 |
| 頁尾即時人數與總數 | 有 | 沒有 | 可查詢，但不適合即時計數 |
| 顯示在 Payload 後台 | 有 | 沒有，要到 Cloudflare 後台看 | 要改寫查詢（SQL API） |
| 網站效能指標 | 沒有 | 有 | 沒有 |
| 隱私 | 不存 IP，瀏覽器存一個隨機 session ID | 不使用 cookie，不蒐集個人資料 | 取決於寫入的內容 |
| 會被廣告攔截器擋掉 | 較少（同網域） | 會 | 較少（同網域） |
| 維護 | 兩個密鑰，加上現有程式 | 一段 script | 重寫寫入與查詢，另需一個 API token |

## 現有架構適合 Workers 嗎

適合。Upstash 用 HTTP 連線，沒有 Workers 上資料庫連線不能跨請求共用的問題。

- 用量：每個開著的分頁每分鐘送一次心跳，每次 4 個指令。免費額度約可支撐每月 12 萬次心跳，也就是約 2,000 小時的閱讀時間，另外還要扣掉造訪、瀏覽與停留時間的寫入。
- 線上人數用 `KEYS online:*` 計算，會掃過所有 key。目前規模沒有問題；流量明顯變大時應改成 sorted set。
- 故障處理：每次請求最多等 3 秒，失敗時計數器隱藏，頁面照常顯示。

## 建議

1. 維持 Upstash，補上密鑰即可恢復，不用改程式。
2. 想看網站效能時，可以另外加上 Cloudflare Web Analytics，兩者不衝突。
3. 目前不需要 Analytics Engine：要重寫程式，保留時間也較短。

資料來源：[Upstash 定價](https://upstash.com/pricing/redis)、[Web Analytics](https://developers.cloudflare.com/web-analytics/about/)、[Web Analytics FAQ](https://developers.cloudflare.com/web-analytics/faq/)、[Analytics Engine 定價](https://developers.cloudflare.com/analytics/analytics-engine/pricing/)、[Analytics Engine 限制](https://developers.cloudflare.com/analytics/analytics-engine/limits/)
