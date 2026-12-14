// src/lib/tags.ts
export const toTagSlug = (name: string) =>
    // 斜線會被當成網址層級，所以和空白一樣換成連字號
    name.trim().toLowerCase().replace(/[\s/]+/g, "-");

// Next 傳進來的動態參數還是編碼過的（例如中文），要先解碼
export const fromTagSlug = (slug: string) => {
    try {
        return decodeURIComponent(slug).replace(/-/g, " ");
    } catch {
        return slug;
    }
};

export function collectTagCounts(tagsList: string[][]) {
    const map = new Map<string, number>();
    for (const tags of tagsList) {
        for (const t of tags ?? []) {
            const key = t.trim();
            if (!key) continue;
            map.set(key, (map.get(key) ?? 0) + 1);
        }
    }
    // 依照次數多到少，再依字母排序
    return [...map.entries()].sort((a, b) =>
        b[1] - a[1] || a[0].localeCompare(b[0], "en")
    );
}
