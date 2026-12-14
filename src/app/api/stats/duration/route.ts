// src/app/api/stats/duration/route.ts
// 接收 navigator.sendBeacon 回報的頁面停留時間
import { redis, recordDuration, withTimeout } from "@/lib/analytics";

const isDev = process.env.NODE_ENV !== "production";

export async function POST(req: Request) {
    if (isDev || !redis) return new Response(null, { status: 204 });

    const body = (await req.json().catch(() => null)) as {
        path?: unknown;
        ms?: unknown;
        first?: unknown;
    } | null;
    if (typeof body?.path !== "string" || !body.path.startsWith("/") || typeof body.ms !== "number") {
        return new Response(null, { status: 400 });
    }

    try {
        await withTimeout(recordDuration(redis, body.path, body.ms, body.first === true));
    } catch (error) {
        console.error("停留時間寫入失敗：", error);
    }

    return new Response(null, { status: 204 });
}
