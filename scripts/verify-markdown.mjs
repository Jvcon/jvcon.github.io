import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { createRenderOptions } from "../src/lib/markdown/config.mjs";
import { renderRssDocument } from "../src/lib/markdown/rss.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const fixtureDir = join(root, "tests/markdown/fixtures");
const markdown = await readFile(join(fixtureDir, "baseline.md"), "utf8");
const calloutsMarkdown = await readFile(join(fixtureDir, "callouts.md"), "utf8");

const pageProcessor = await createMarkdownProcessor(createRenderOptions());
const page = await pageProcessor.render(markdown);
const rss = await renderRssDocument(markdown);
const pageCallouts = await pageProcessor.render(calloutsMarkdown);
const rssCallouts = await renderRssDocument(calloutsMarkdown);

const checks = [];
function check(name, predicate) {
  checks.push({ name, pass: Boolean(predicate) });
}

// Shared page/core pipeline
check("page renders heading with a stable id", /<h2 id="[^"]+">/.test(page.code));
check("page keeps GFM table", page.code.includes("<table>"));
check("page keeps strikethrough", page.code.includes("<del>删除线</del>"));
check("page keeps task list controls", page.code.includes('type="checkbox"'));
check("page applies external link policy", page.code.includes('target="_blank"') && page.code.includes("nofollow"));
check("page renders inline and display math", page.code.includes('class="katex"') && page.code.includes('class="katex-display"'));
check("page highlights code with Shiki", page.code.includes("astro-code") && page.code.includes('data-language="js"'));
check("page wraps images as figures", page.code.includes('<figure class="rehype-figure">') && page.code.includes("<figcaption>示例图片</figcaption>"));
check("page produces heading metadata", page.metadata.headings.length > 0 && page.metadata.headings.every((h) => h.slug));

// RSS projection
check("rss keeps the same heading outline", JSON.stringify(rss.headings) === JSON.stringify(page.metadata.headings));
check("rss keeps heading ids", /<h2 id="[^"]+">/.test(rss.html));
check("rss keeps GFM table and strikethrough", rss.html.includes("<table>") && rss.html.includes("<del>删除线</del>"));
check("rss keeps figure and alt text", rss.html.includes("<figure") && rss.html.includes('alt="示例图片"') && rss.html.includes("<figcaption>"));
check("rss keeps external link policy", rss.html.includes('target="_blank"') && rss.html.includes("nofollow"));
check("rss projects inline math to readable TeX", rss.html.includes('class="math math-inline"') && rss.html.includes("x^2 + y^2"));
check("rss projects display math to a code block", rss.html.includes('class="math math-display"') && rss.html.includes("a^2 + b^2 = c^2"));
check("rss removes KaTeX markup", !rss.html.includes("katex"));
check("rss projects highlighted code to plain pre/code", rss.html.includes('class="language-js"') && rss.html.includes("const answer = 42;"));
check("rss removes Shiki markup and inline styles", !rss.html.includes("astro-code") && !rss.html.includes("style="));
check("rss keeps Mermaid source as readable code", rss.html.includes("graph TD") && rss.html.includes("A[Markdown]"));
check("rss strips scripts and their contents", !rss.html.includes("<script") && !rss.html.includes("alert("));

// Callouts: valid GitHub alerts become semantic asides in both outputs.
const calloutTypes = [
  ["note", "说明"],
  ["tip", "提示"],
  ["important", "重要"],
  ["warning", "注意"],
  ["caution", "警告"],
];
function calloutAsides(html) {
  return [...html.matchAll(/<aside\b[^>]*>[\s\S]*?<\/aside>/g)].map((match) => match[0]);
}
const pageAsides = calloutAsides(pageCallouts.code);
const rssAsides = calloutAsides(rssCallouts.html);
check("page renders five callouts as asides", pageAsides.length === 5);
check("rss renders five callouts as asides", rssAsides.length === 5);
for (const [type, title] of calloutTypes) {
  const pageAside = pageAsides.find((html) => html.includes(`callout--${type}`));
  const rssAside = rssAsides.find((html) => html.includes(`callout--${type}`));
  check(
    `page callout ${type} has semantic attributes and visible title`,
    pageAside?.includes(`data-callout="${type}"`) &&
      pageAside.includes('role="note"') &&
      pageAside.includes(`class="callout-title">${title}</p>`),
  );
  check(
    `rss callout ${type} keeps class and visible title`,
    rssAside?.includes(`callout--${type}`) &&
      rssAside.includes('role="note"') &&
      rssAside.includes(`>${title}</p>`),
  );
}
const tipAside = pageAsides.find((html) => html.includes("callout--tip")) ?? "";
const rssTipAside = rssAsides.find((html) => html.includes("callout--tip")) ?? "";
check("page callout keeps rich body content", tipAside.includes("<strong>最小示例</strong>") && tipAside.includes("<ul>") && tipAside.includes("写清楚输入与输出"));
check("rss callout keeps rich body content", rssTipAside.includes("<strong>最小示例</strong>") && rssTipAside.includes("<ul>") && rssTipAside.includes("写清楚输入与输出"));
const importantAside = pageAsides.find((html) => html.includes("callout--important")) ?? "";
check("page callout keeps inline code and links", importantAside.includes("<code>code</code>") && importantAside.includes('href="https://example.com"'));
check("valid callouts do not leak marker syntax", [...pageAsides, ...rssAsides].every((html) => !html.includes("[!")));
check("page keeps invalid markers as ordinary blockquotes", (pageCallouts.code.match(/<blockquote>/g) ?? []).length === 5);
check("rss keeps invalid markers as ordinary blockquotes", (rssCallouts.html.match(/<blockquote>/g) ?? []).length === 5);
check("escaped, lowercase, inline and misplaced markers remain text", ["[!NOTE] 同一行", "[!UNKNOWN]", "[!note]", "[!TIP]", "转义标记保持普通引用"].every((text) => pageCallouts.code.includes(text) && rssCallouts.html.includes(text)));

// Determinism
const pageAgain = await pageProcessor.render(markdown);
const rssAgain = await renderRssDocument(markdown);
check("page output is deterministic", pageAgain.code === page.code);
check("rss output is deterministic", rssAgain.html === rss.html);

let failed = 0;
for (const { name, pass } of checks) {
  if (!pass) failed += 1;
  console.log(`${pass ? "ok" : "FAIL"}  ${name}`);
}
if (failed > 0) {
  console.error(`\n${failed} Markdown check(s) failed.`);
  process.exitCode = 1;
} else {
  console.log(`\n${checks.length} Markdown checks passed.`);
}
