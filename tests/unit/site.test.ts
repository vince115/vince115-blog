import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { alternates, jsonLd, siteUrl } from "../../src/lib/seo";
import MDXRemoteContent from "../../src/components/front/MDXRemoteContent";

// tsx 用傳統 JSX 轉換，需要全域的 React
Object.assign(globalThis, { React });

const render = async (source: string) => renderToStaticMarkup(await MDXRemoteContent({ source }));

test("網址結尾沒有斜線，canonical 一併帶 RSS", () => {
  assert.ok(!siteUrl.endsWith("/"));
  assert.equal(alternates("/blog").canonical, "/blog");
  assert.ok(alternates("/blog").types["application/rss+xml"]);
});

test("JSON-LD 內容無法提早結束 script", () => {
  const { __html } = jsonLd({ headline: "</script><script>alert(1)</script>" });
  assert.ok(!__html.includes("<"));
  assert.equal(JSON.parse(__html).headline, "</script><script>alert(1)</script>");
});

test("MDX：程式碼上色、表格、HTML 標籤", async () => {
  const html = await render('# 標題\n\n```ts\nconst a = 1\n```\n\n|a|b|\n|-|-|\n|1|2|\n\n<div className="box">內文</div>');
  for (const part of ["<h1>標題</h1>", "data-rehype-pretty-code-figure", "--shiki-dark", "<table>", 'class="box"']) {
    assert.ok(html.includes(part), part);
  }
});

test("MDX：運算式與 import 一律不執行", async () => {
  const html = await render('import x from "y"\n\n前 {globalThis.process.version} 後\n\n<div title={evil()}>x</div>');
  assert.ok(html.includes("前  後") && html.includes("<div>x</div>"), html);
});

test("MDX：沒收錄的語言顯示成純文字，不會出錯", async () => {
  const html = await render("```cobol\nDISPLAY 1\n```");
  assert.ok(html.includes("DISPLAY 1"), html);
});
