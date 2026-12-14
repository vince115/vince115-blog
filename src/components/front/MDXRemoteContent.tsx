// src/components/MDXRemoteContent.tsx
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import Link from "next/link";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import { unified } from "unified";
import { visit, SKIP } from "unist-util-visit";
import remarkParse from "remark-parse";
import remarkMdx from "remark-mdx";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypePrettyCode from "rehype-pretty-code";
import { createHighlighter } from "shiki";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

// 自訂 MDX 元件
const CustomLink = (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => {
  const href = props.href;
  const isInternal = href && (href.startsWith("/") || href.startsWith("#"));

  if (isInternal) {
    return <Link href={href as string}>{props.children}</Link>;
  }

  return (
    <a
      target="_blank"
      rel="noopener noreferrer"
      className="text-pink-500 hover:underline"
      {...props}
    />
  );
};

// 自訂 Instagram 元件
const InstagramEmbed = ({ url }: { url: string }) => {
  if (!url) return null;
  let postId = "";
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.pathname.startsWith('/p/') || parsedUrl.pathname.startsWith('/reel/')) {
        const segments = parsedUrl.pathname.split('/');
        postId = segments[2];
    }
  } catch (e) {}

  if (!postId) return <p className="text-red-500 text-sm">無效的 Instagram 網址</p>;

  return (
    <iframe
      src={`https://www.instagram.com/p/${postId}/embed`}
      className="w-full max-w-[400px] mx-auto min-h-[500px] border border-gray-200 dark:border-white/10 rounded-xl shadow-sm my-8"
      frameBorder="0"
      scrolling="no"
      allowTransparency={true}
      allow="encrypted-media"
    />
  );
};

const components: Record<string, React.ComponentType<any>> = {
  a: CustomLink as any,
  Instagram: InstagramEmbed,
};

// 移除 {…} 運算式與 import/export，只保留標籤與字串屬性（與 next-mdx-remote 預設的 blockJS 相同）
function remarkBlockJs() {
  return (tree: any) => {
    visit(tree, (node: any, index, parent: any) => {
      if (["mdxjsEsm", "mdxFlowExpression", "mdxTextExpression"].includes(node.type) && parent) {
        parent.children.splice(index, 1);
        return [SKIP, index as number];
      }
      if (node.attributes) {
        node.attributes = node.attributes.filter(
          (a: any) => a.type === "mdxJsxAttribute" && (a.value == null || typeof a.value === "string")
        );
      }
    });
  };
}

// Cloudflare Workers 禁止執行期產生程式碼（eval、new Function、動態編譯 WASM），
// 所以不用 next-mdx-remote，而是直接把語法樹轉成 React；Shiki 也改用純 JS 的 regex 引擎
const processor = unified()
  .use(remarkParse as any)
  .use(remarkMdx as any)
  .use(remarkGfm)
  .use(remarkBlockJs)
  .use(remarkRehype, { passThrough: ["mdxJsxFlowElement", "mdxJsxTextElement"] as any })
  .use(rehypePrettyCode, {
    theme: {
      light: "github-light",
      dark: "one-dark-pro",
    },
    keepBackground: true,
    getHighlighter: (options: any) =>
      createHighlighter({ ...options, engine: createJavaScriptRegexEngine({ forgiving: true }) }),
  });

interface MDXRemoteContentProps {
  source: string;
  className?: string;
}

// ⚠️ 這是 React Server Component，直接在 Server 端編譯 MDX
export default async function MDXRemoteContent({
  source,
  className = "",
}: MDXRemoteContentProps) {
  const tree = await processor.run(processor.parse(source) as any);

  return (
    <div className={`prose prose-slate dark:prose-invert max-w-none ${className}`}>
      {toJsxRuntime(tree as any, { Fragment, jsx, jsxs, components: components as any })}
    </div>
  );
}
