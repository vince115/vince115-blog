// src/lib/highlighter.ts
// 程式碼上色。只收常用語言：完整的 Shiki 有 200 多種語言，會讓 Worker 大到超過
// Cloudflare 的啟動時間上限而無法部署。沒收錄的語言會顯示成沒有顏色的純文字。
import { createdBundledHighlighter } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

const javascript = () => import("shiki/langs/javascript.mjs");
const typescript = () => import("shiki/langs/typescript.mjs");
const shell = () => import("shiki/langs/shellscript.mjs");
const yaml = () => import("shiki/langs/yaml.mjs");
const markdown = () => import("shiki/langs/markdown.mjs");
const python = () => import("shiki/langs/python.mjs");
const docker = () => import("shiki/langs/docker.mjs");

// 給 MDXRemoteContent 用；next.config.mjs 也把 rehype-pretty-code 內部引用的 shiki 指到這裡
export const getHighlighter = createdBundledHighlighter({
    langs: {
        javascript, js: javascript, mjs: javascript,
        typescript, ts: typescript,
        jsx: () => import("shiki/langs/jsx.mjs"),
        tsx: () => import("shiki/langs/tsx.mjs"),
        shellscript: shell, shell, bash: shell, sh: shell, zsh: shell,
        yaml, yml: yaml,
        markdown, md: markdown,
        python, py: python,
        docker, dockerfile: docker,
        html: () => import("shiki/langs/html.mjs"),
        css: () => import("shiki/langs/css.mjs"),
        json: () => import("shiki/langs/json.mjs"),
        sql: () => import("shiki/langs/sql.mjs"),
        graphql: () => import("shiki/langs/graphql.mjs"),
        java: () => import("shiki/langs/java.mjs"),
        go: () => import("shiki/langs/go.mjs"),
        diff: () => import("shiki/langs/diff.mjs"),
    },
    themes: {
        "github-light": () => import("shiki/themes/github-light.mjs"),
        "one-dark-pro": () => import("shiki/themes/one-dark-pro.mjs"),
    },
    // Workers 不能動態編譯 WASM，所以用純 JS 的 regex 引擎
    engine: () => createJavaScriptRegexEngine({ forgiving: true }),
});
