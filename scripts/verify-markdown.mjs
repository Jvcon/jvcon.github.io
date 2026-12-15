import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { createPageRenderOptions } from "../src/lib/markdown/config.mjs";
import { rehypePagefindIgnore } from "../src/lib/markdown/rehype-pagefind-ignore.mjs";
import { renderRssDocument } from "../src/lib/markdown/rss.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const fixtureDir = join(root, "tests/markdown/fixtures");
const markdown = await readFile(join(fixtureDir, "baseline.md"), "utf8");
const calloutsMarkdown = await readFile(join(fixtureDir, "callouts.md"), "utf8");
const footnotesMarkdown = await readFile(join(fixtureDir, "footnotes.md"), "utf8");
const imagesMarkdown = await readFile(join(fixtureDir, "images.md"), "utf8");
const site = "https://blog.ques.fun";

const pageProcessor = await createMarkdownProcessor(createPageRenderOptions());
const page = await pageProcessor.render(markdown);
const rss = await renderRssDocument(markdown, { site });
const pageCallouts = await pageProcessor.render(calloutsMarkdown);
const rssCallouts = await renderRssDocument(calloutsMarkdown, { site });
const pageFootnotes = await pageProcessor.render(footnotesMarkdown);
const rssFootnotes = await renderRssDocument(footnotesMarkdown, { site });
const pageImages = await pageProcessor.render(imagesMarkdown);
const rssImages = await renderRssDocument(imagesMarkdown, { site });

const checks = [];
function check(name, predicate) {
  checks.push({ name, pass: Boolean(predicate) });
}

function fragmentHrefs(html) {
  return [...html.matchAll(/href="#([^"]+)"/g)].map((match) => decodeURIComponent(match[1]));
}

function fragmentTargetsResolve(html) {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const hrefs = fragmentHrefs(html);
  return hrefs.length > 0 && hrefs.every((href) => ids.has(href));
}

// Shared page/core pipeline
check("page renders heading with a stable id", /<h2 id="[^"]+">/.test(page.code));
check("page keeps GFM table", page.code.includes("<table>"));
check("page wraps tables in a focusable scroll container", page.code.includes('<div class="table-scroll" tabindex="0">') && page.code.includes("</table></div>"));
check("page keeps strikethrough", page.code.includes("<del>删除线</del>"));
check("page keeps task list controls", page.code.includes('type="checkbox"'));
check("page applies external link policy", page.code.includes('target="_blank"') && page.code.includes("nofollow"));
check("page keeps internal links relative", page.code.includes('href="/blog/demo"') && !page.code.includes('href="https://blog.ques.fun/blog/demo"'));
check("page renders inline and display math", page.code.includes('class="katex"') && page.code.includes('class="katex-display"'));
check("page marks KaTeX markup ignored by search", /<span[^>]*class="katex"[^>]*data-pagefind-ignore/.test(page.code));
check("page highlights code with Shiki", page.code.includes("astro-code") && page.code.includes('data-language="js"'));
check("page marks Mermaid source ignored by search", /<pre[^>]*data-language="mermaid"[^>]*data-pagefind-ignore/.test(page.code));
const rawMermaid = {
  type: "root",
  children: [{ type: "raw", value: '<pre class="mermaid">graph TD</pre>' }],
};
rehypePagefindIgnore()(rawMermaid);
check("page marks raw astro-mermaid HTML ignored by search", rawMermaid.children[0].value.includes('class="mermaid" data-pagefind-ignore'));
check("page wraps images as figures", page.code.includes('<figure class="rehype-figure">') && page.code.includes("<figcaption>图注</figcaption>"));
check("page keeps image alt text when using title caption", page.code.includes('alt="示例图片"') && page.code.includes('title="图注"'));
check("page produces heading metadata", page.metadata.headings.length > 0 && page.metadata.headings.every((h) => h.slug));

// Images: explicit title is the visible caption, alt is always preserved, inline images stay inline.
check("page image without title has no figcaption", pageImages.code.includes('<figure class="rehype-figure"><img src="/images/alt-only.png" alt="只有替代文本的图片"></figure>'));
check("page inline image keeps surrounding paragraph text", /<p>段落中有一张 <img src="\/images\/inline\.png" alt="行内图片"> 图片，不应变成 figure。<\/p>/.test(pageImages.code));
check("page wraps only standalone title image with figcaption", pageImages.code.includes("<figcaption>这是图注</figcaption>") && (pageImages.code.match(/<figcaption>/g) ?? []).length === 1);
check("rss keeps figure caption from title and keeps alt", rssImages.html.includes("<figcaption>这是图注</figcaption>") && rssImages.html.includes('alt="带图注的图片"') && rssImages.html.includes('alt="只有替代文本的图片"'));
check("rss keeps inline image in paragraph", /<p>段落中有一张 <img[^>]*src="https:\/\/blog\.ques\.fun\/images\/inline\.png"[^>]*alt="行内图片"[^>]*> 图片，不应变成 figure。<\/p>/.test(rssImages.html));

// RSS projection
check("rss keeps the same heading outline", JSON.stringify(rss.headings) === JSON.stringify(page.metadata.headings));
check("rss keeps heading ids", /<h2 id="[^"]+">/.test(rss.html));
check("rss keeps GFM table and strikethrough", rss.html.includes("<table>") && rss.html.includes("<del>删除线</del>"));
check("rss does not carry page-only table wrapper", !rss.html.includes("table-scroll") && !rss.html.includes("tabindex"));
check("rss keeps figure and alt text", rss.html.includes("<figure") && rss.html.includes('alt="示例图片"') && rss.html.includes("<figcaption>图注</figcaption>"));
check("rss keeps external link policy", rss.html.includes('target="_blank"') && rss.html.includes("nofollow"));
check("rss resolves relative links and images to absolute URLs", rss.html.includes('src="https://blog.ques.fun/images/example.png"') && rss.html.includes('href="https://blog.ques.fun/blog/demo"'));
check("rss preserves fragment links", fragmentHrefs(rss.html).includes("标题-强调") && !rss.html.includes('href="https://blog.ques.fun/#'));
check("rss projects inline math to readable TeX", rss.html.includes('class="math math-inline"') && rss.html.includes("x^2 + y^2"));
check("rss projects display math to a code block", rss.html.includes('class="math math-display"') && rss.html.includes("a^2 + b^2 = c^2"));
check("rss removes KaTeX markup", !rss.html.includes("katex"));
check("rss projects highlighted code to plain pre/code", rss.html.includes('class="language-js"') && rss.html.includes("const answer = 42;"));
check("rss removes Shiki markup and inline styles", !rss.html.includes("astro-code") && !rss.html.includes("style="));
check("rss keeps Mermaid source as readable code", rss.html.includes("graph TD") && rss.html.includes("A[Markdown]"));
check("rss strips scripts and their contents", !rss.html.includes("<script") && !rss.html.includes("alert("));
check("rss omits page-only search markers", !rss.html.includes("data-pagefind-ignore"));

// Footnotes: localized labels, no synthetic heading in outline, working anchors in both outputs.
check("page localizes footnote label", pageFootnotes.code.includes('<p class="footnotes-label" id="footnote-label">脚注</p>'));
check("page footnote backrefs are localized", pageFootnotes.code.includes('aria-label="返回引用 1"') && pageFootnotes.code.includes('aria-label="返回引用 1-2"') && !pageFootnotes.code.includes("Back to reference"));
check("page footnote outline excludes synthetic label heading", pageFootnotes.metadata.headings.length === 1 && pageFootnotes.metadata.headings[0].slug === "正文");
check("page footnote fragment links resolve", fragmentTargetsResolve(pageFootnotes.code));
check("rss keeps footnote label visible text", rssFootnotes.html.includes("脚注"));
check("rss footnote outline matches page outline", JSON.stringify(rssFootnotes.headings) === JSON.stringify(pageFootnotes.metadata.headings));
check("rss keeps localized footnote backref label", rssFootnotes.html.includes('aria-label="返回引用 1"') && rssFootnotes.html.includes('aria-label="返回引用 1-2"') && !rssFootnotes.html.includes("Back to reference"));
check("rss footnote fragment links resolve", fragmentTargetsResolve(rssFootnotes.html));
check("rss marks footnote backref ignored by pagefind only on page", pageFootnotes.code.includes('data-footnote-backref=""') && pageFootnotes.code.includes("data-pagefind-ignore") && !rssFootnotes.html.includes("data-pagefind-ignore"));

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
const rssAgain = await renderRssDocument(markdown, { site });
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
