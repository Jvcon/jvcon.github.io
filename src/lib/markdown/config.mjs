import { unified } from "@astrojs/markdown-remark";
import rehypeExternalLinks from "rehype-external-links";
import rehypeFigure from "rehype-figure";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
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
      rehypePlugins: createRehypePlugins(),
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
    shikiConfig: createShikiConfig(),
  };
}
