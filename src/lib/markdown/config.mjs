import { unified } from "@astrojs/markdown-remark";
import rehypeExternalLinks from "rehype-external-links";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { rehypeFigure } from "./rehype-figure.mjs";
import { rehypePagefindIgnore } from "./rehype-pagefind-ignore.mjs";
import { rehypeTableScroll } from "./rehype-table-scroll.mjs";
import { remarkCallouts } from "./remark-callouts.mjs";

/**
 * Markdown capability owner for this site.
 *
 * Astro pages and non-page outputs both build their plugin lists here so a
 * syntax capability does not get enabled on one path and forgotten on another.
 * Factory functions return fresh arrays/processor instances because integrations
 * may mutate the options they receive.
 */

export function createRemarkPlugins() {
  return [remarkMath, remarkCallouts];
}

export function createRemarkRehypeOptions() {
  return {
    footnoteLabel: "脚注",
    footnoteLabelTagName: "p",
    footnoteLabelProperties: { className: ["footnotes-label"] },
    footnoteBackLabel: (referenceIndex, rereferenceIndex) =>
      `返回引用 ${referenceIndex + 1}${rereferenceIndex > 1 ? `-${rereferenceIndex}` : ""}`,
  };
}

export function createRehypePlugins() {
  return [
    [
      rehypeExternalLinks,
      {
        target: "_blank",
        rel: ["nofollow", "noopener", "noreferrer"],
      },
    ],
    rehypeKatex,
    rehypeFigure,
  ];
}

export function createPageRehypePlugins() {
  return [...createRehypePlugins(), rehypeTableScroll, rehypePagefindIgnore];
}

export function createShikiConfig() {
  return {
    themes: {
      light: "github-light",
      dark: "github-dark",
    },
    wrap: true,
  };
}

/**
 * Options for Astro's built-in markdown config. Uses the unified processor
 * explicitly so pages and RSS share the same remark/rehype stack.
 */
export function createAstroMarkdownConfig() {
  return {
    processor: unified({
      remarkPlugins: createRemarkPlugins(),
      rehypePlugins: createPageRehypePlugins(),
      remarkRehype: createRemarkRehypeOptions(),
    }),
    shikiConfig: createShikiConfig(),
  };
}

/**
 * Options for `createMarkdownProcessor()` from `@astrojs/markdown-remark`.
 * `extraRehypePlugins` are appended after the shared rehype plugins, which is
 * where output-specific projections (for example RSS) belong.
 */
export function createRenderOptions(extraRehypePlugins = []) {
  return {
    remarkPlugins: createRemarkPlugins(),
    rehypePlugins: [...createRehypePlugins(), ...extraRehypePlugins],
    remarkRehype: createRemarkRehypeOptions(),
    shikiConfig: createShikiConfig(),
  };
}

/** Options for page-like consumers that also need presentation structure. */
export function createPageRenderOptions() {
  return createRenderOptions([rehypeTableScroll, rehypePagefindIgnore]);
}
