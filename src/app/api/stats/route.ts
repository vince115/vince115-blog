// src/app/api/stats/route.ts
import type { Redis } from "@upstash/redis";
import { redis, recordVisit, recordPageView, withTimeout } from "@/lib/analytics";

const isDev = process.env.NODE_ENV !== "production";

// 本地開發、沒有設定金鑰或 Redis 故障時都回這個；前端會隱藏計數器，網站照常運作
const unavailable = () => Response.json({ visitors: 0, online: 0, available: false });

async function readTotals(r: Redis) {
    const [visits, onlineKeys] = await Promise.all([
        r.get<number>("visits:total"),
        r.keys("online:*"),
    ]);
    return Response.json({
        visitors: visits ?? 0,
        online: onlineKeys.length,
        available: true,
    });
}

async function recordPing(r: Redis, req: Request, sid: string, searchParams: URLSearchParams) {
    const seenKey = `seen:${sid}`;
    const seen = await r.get<number>(seenKey);

    if (!seen) {
        await r.set(seenKey, 1, { ex: 60 * 60 * 6 });
        await r.incr("visits:total");
        await recordVisit(r, req, sid, searchParams.get("ref") || "");
    }

    // 只有換頁時 client 才會帶 path，心跳不帶
    const path = searchParams.get("path");
    if (path) await recordPageView(r, path);

    await r.set(`online:${sid}`, Date.now(), { ex: 90 });
    return readTotals(r);
}

export async function POST(req: Request) {
    const { searchParams } = new URL(req.url);
    const sid = searchParams.get("sid");
    if (!sid) return Response.json({ error: "missing sid" }, { status: 400 });
    if (isDev || !redis) return unavailable();

    try {
        return await withTimeout(recordPing(redis, req, sid, searchParams));
    } catch (error) {
        console.error("訪客統計寫入失敗：", error);
        return unavailable();
    }
}

export async function GET() {
    if (isDev || !redis) return unavailable();
    try {
        return await withTimeout(readTotals(redis));
    } catch (error) {
        console.error("訪客統計讀取失敗：", error);
        return unavailable();
    }
}
