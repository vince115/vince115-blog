// src/lib/analytics.ts
// 訪客數據：寫入（/api/stats）與讀取（後台 Analytics 頁）共用的 Redis key 與邏輯
import { Redis } from "@upstash/redis";

const hasKV =
    !!process.env.KV_REST_API_URL && !!process.env.KV_REST_API_TOKEN;

export const redis = hasKV
    ? new Redis({
        url: process.env.KV_REST_API_URL!,
        token: process.env.KV_REST_API_TOKEN!,
        retry: { retries: 1 },
    })
    : null;

// 統計服務沒有回應時盡快放棄，不要讓請求一直掛著
export function withTimeout<T>(work: Promise<T>, ms = 3000): Promise<T> {
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`超過 ${ms}ms 沒有回應`)), ms);
    });
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

// 每日數據保留天數
const TTL = 60 * 60 * 24 * 120;

// 以台北時間切日
export function dayKey(date = new Date()) {
    return new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function lastDays(n: number) {
    const now = Date.now();
    return Array.from({ length: n }, (_, i) =>
        dayKey(new Date(now - (n - 1 - i) * 24 * 60 * 60 * 1000))
    );
}

const k = {
    pv: (d: string) => `a:pv:${d}`,
    visits: (d: string) => `a:visits:${d}`,
    uv: (d: string) => `a:uv:${d}`,
    pages: (d: string) => `a:pages:${d}`,
    ref: (d: string) => `a:ref:${d}`,
    country: (d: string) => `a:country:${d}`,
    device: (d: string) => `a:device:${d}`,
    browser: (d: string) => `a:browser:${d}`,
    dur: (d: string) => `a:dur:${d}`,
    durTotal: (d: string) => `a:durtotal:${d}`,
    durViews: (d: string) => `a:durn:${d}`,
    durViewsTotal: (d: string) => `a:durcount:${d}`,
};

// 單次回報上限：分頁開著忘了關不該拉高平均
const MAX_DURATION_MS = 30 * 60 * 1000;

function parseDevice(ua: string) {
    if (/bot|crawl|spider|slurp|preview/i.test(ua)) return "Bot";
    if (/ipad|tablet/i.test(ua)) return "Tablet";
    if (/mobi|iphone|android/i.test(ua)) return "Mobile";
    return "Desktop";
}

function parseBrowser(ua: string) {
    if (/edg\//i.test(ua)) return "Edge";
    if (/opr\/|opera/i.test(ua)) return "Opera";
    if (/samsungbrowser/i.test(ua)) return "Samsung";
    if (/firefox|fxios/i.test(ua)) return "Firefox";
    if (/chrome|crios/i.test(ua)) return "Chrome";
    if (/safari/i.test(ua)) return "Safari";
    return "Other";
}

function parseReferrer(ref: string, req: Request) {
    if (!ref) return "";
    try {
        const host = new URL(ref).hostname.replace(/^www\./, "");
        if (host === new URL(req.url).hostname.replace(/^www\./, "")) return "";
        return host;
    } catch {
        return "";
    }
}

// 新的一次造訪（同一 sid 6 小時內只算一次）
export async function recordVisit(r: Redis, req: Request, sid: string, ref: string) {
    const d = dayKey();
    const ua = req.headers.get("user-agent") || "";
    const country = req.headers.get("cf-ipcountry") || "Unknown";
    const referrer = parseReferrer(ref, req) || "(direct)";

    const p = r.pipeline();
    p.incr(k.visits(d));
    p.pfadd(k.uv(d), sid);
    p.zincrby(k.country(d), 1, country);
    p.zincrby(k.device(d), 1, parseDevice(ua));
    p.zincrby(k.browser(d), 1, parseBrowser(ua));
    p.zincrby(k.ref(d), 1, referrer);
    for (const key of [k.visits(d), k.uv(d), k.country(d), k.device(d), k.browser(d), k.ref(d)]) {
        p.expire(key, TTL);
    }
    await p.exec();
}

function cleanPath(path: string) {
    return path.split(/[?#]/)[0].slice(0, 200) || "/";
}

// 每次換頁算一次瀏覽
export async function recordPageView(r: Redis, path: string) {
    const d = dayKey();
    const clean = cleanPath(path);
    const p = r.pipeline();
    p.incr(k.pv(d));
    p.zincrby(k.pages(d), 1, clean);
    p.expire(k.pv(d), TTL);
    p.expire(k.pages(d), TTL);
    await p.exec();
}

// 頁面在前景的停留時間（毫秒）；同一次瀏覽可能分多次回報，first 標記該次瀏覽的第一筆
// 平均值 = 總時間 ÷ 有回報時間的瀏覽數（沒回報的瀏覽不拉低平均）
export async function recordDuration(r: Redis, path: string, ms: number, first: boolean) {
    const d = dayKey();
    const clean = cleanPath(path);
    const value = Math.round(Math.min(Math.max(ms, 0), MAX_DURATION_MS));
    if (!value) return;
    const p = r.pipeline();
    p.hincrby(k.dur(d), clean, value);
    p.incrby(k.durTotal(d), value);
    if (first) {
        p.hincrby(k.durViews(d), clean, 1);
        p.incr(k.durViewsTotal(d));
    }
    for (const key of [k.dur(d), k.durTotal(d), k.durViews(d), k.durViewsTotal(d)]) {
        p.expire(key, TTL);
    }
    await p.exec();
}

export type Ranked = { name: string; count: number; avgMs?: number | null }[];

export type AnalyticsSummary = {
    days: { date: string; pv: number; visits: number; uv: number; avgMs: number | null }[];
    totals: {
        pv: number;
        visits: number;
        uv: number;
        allTimeVisits: number;
        online: number;
        avgMs: number | null;
    };
    pages: Ranked;
    referrers: Ranked;
    countries: Ranked;
    devices: Ranked;
    browsers: Ranked;
};

function average(total: number, count: number) {
    return count ? total / count : null;
}

function toRanked(map: Map<string, number>, limit = 20): Ranked {
    return [...map.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);
}

export async function getAnalytics(r: Redis, range: number): Promise<AnalyticsSummary> {
    const dates = lastDays(range);
    const zsets = ["pages", "ref", "country", "device", "browser"] as const;

    const p = r.pipeline();
    for (const d of dates) {
        p.get(k.pv(d));
        p.get(k.visits(d));
        p.pfcount(k.uv(d));
        p.get(k.durTotal(d));
        p.hgetall(k.dur(d));
        p.get(k.durViewsTotal(d));
        p.hgetall(k.durViews(d));
    }
    for (const d of dates) {
        for (const z of zsets) p.zrange(k[z](d), 0, 99, { rev: true, withScores: true });
    }
    const [firstUv, ...restUv] = dates.map(k.uv);
    p.pfcount(firstUv, ...restUv);
    p.get("visits:total");
    const res = (await p.exec()) as unknown[];

    let i = 0;
    const durByPath = new Map<string, number>();
    const durViewsByPath = new Map<string, number>();
    const addHash = (map: Map<string, number>, hash: unknown) => {
        for (const [path, n] of Object.entries((hash as Record<string, unknown> | null) ?? {})) {
            map.set(path, (map.get(path) ?? 0) + Number(n));
        }
    };
    const days = dates.map((date) => {
        const pv = Number(res[i++] ?? 0);
        const visits = Number(res[i++] ?? 0);
        const uv = Number(res[i++] ?? 0);
        const durTotal = Number(res[i++] ?? 0);
        addHash(durByPath, res[i++]);
        const durViews = Number(res[i++] ?? 0);
        addHash(durViewsByPath, res[i++]);
        return { date, pv, visits, uv, durTotal, durViews, avgMs: average(durTotal, durViews) };
    });

    const maps = Object.fromEntries(zsets.map((z) => [z, new Map<string, number>()])) as Record<
        (typeof zsets)[number],
        Map<string, number>
    >;
    for (let di = 0; di < dates.length; di++) {
        for (const z of zsets) {
            const flat = (res[i++] as (string | number)[]) ?? [];
            for (let j = 0; j < flat.length; j += 2) {
                const name = String(flat[j]);
                maps[z].set(name, (maps[z].get(name) ?? 0) + Number(flat[j + 1]));
            }
        }
    }

    const uvTotal = Number(res[i++] ?? 0);
    const allTimeVisits = Number(res[i++] ?? 0);

    // 線上人數沿用 /api/stats 的 online:* key
    const online = (await r.keys("online:*")).length;

    const pv = days.reduce((s, d) => s + d.pv, 0);
    const durTotal = days.reduce((s, d) => s + d.durTotal, 0);
    const durViews = days.reduce((s, d) => s + d.durViews, 0);
    const pages = toRanked(maps.pages).map((p) => ({
        ...p,
        avgMs: average(durByPath.get(p.name) ?? 0, durViewsByPath.get(p.name) ?? 0),
    }));

    return {
        days: days.map(({ durTotal: _t, durViews: _v, ...d }) => d),
        totals: {
            pv,
            visits: days.reduce((s, d) => s + d.visits, 0),
            uv: uvTotal,
            allTimeVisits,
            online,
            avgMs: average(durTotal, durViews),
        },
        pages,
        referrers: toRanked(maps.ref),
        countries: toRanked(maps.country),
        devices: toRanked(maps.device),
        browsers: toRanked(maps.browser),
    };
}
