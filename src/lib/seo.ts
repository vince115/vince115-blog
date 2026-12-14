// src/lib/seo.ts
// 所有絕對網址都從 siteUrl 產生；換網域時只要改 NEXT_PUBLIC_SITE_URL（見 docs/deployment.md）
export const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://blog.vince115.workers.dev"
).replace(/\/+$/, "");

// 頁面自己的 alternates 會整組蓋掉 layout 的設定，所以 RSS 連結要一起帶
export function alternates(path: string) {
    return {
        canonical: path,
        types: {
            "application/rss+xml": [{ url: "/feed.xml", title: "RSS Feed" }],
        },
    };
}

// 放進 <script> 前把 < 跳脫，避免內容提早結束標籤
export function jsonLd(data: Record<string, unknown>) {
    return {
        __html: JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c"),
    };
}
