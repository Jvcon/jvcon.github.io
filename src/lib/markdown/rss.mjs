import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import sanitizeHtml from "sanitize-html";
import { createRenderOptions } from "./config.mjs";

/**
 * RSS is a reduced presentation of the shared Markdown pipeline:
 * - math is projected to readable TeX code instead of KaTeX + CSS;
 * - highlighted code is projected to plain pre/code without theme styles;
 * - HTML is sanitized before it leaves the site.
 */

function textContent(node) {
  if (node.type === "text") {
    return node.value ?? "";
  }
  return (node.children ?? []).map(textContent).join("");
}

function classList(node) {
  const value = node.properties?.className ?? node.properties?.class;
  if (Array.isArray(value)) {
    return value.map(String);
  }
  return typeof value === "string" ? value.split(/\s+/).filter(Boolean) : [];
}

function hasClass(node, name) {
  return node.type === "element" && classList(node).includes(name);
}

function findTexAnnotation(node) {
  if (
    node.type === "element" &&
    node.tagName === "annotation" &&
    String(node.properties?.encoding ?? "") === "application/x-tex"
  ) {
    return textContent(node).trim();
  }
  for (const child of node.children ?? []) {
    const found = findTexAnnotation(child);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

function element(tagName, properties, children) {
  return { type: "element", tagName, properties, children };
}

function codeElement(properties, value) {
  return element("code", properties, [{ type: "text", value }]);
}

function transformNode(node) {
  if (node.type !== "element") {
    return null;
  }

  if (hasClass(node, "katex-display")) {
    const tex = findTexAnnotation(node);
    if (tex !== undefined) {
      return element("pre", {}, [
        codeElement({ className: ["math", "math-display"] }, tex),
      ]);
    }
  }

  if (hasClass(node, "katex")) {
    const tex = findTexAnnotation(node);
    if (tex !== undefined) {
      return codeElement({ className: ["math", "math-inline"] }, tex);
    }
  }

  const language =
    node.tagName === "pre"
      ? (node.properties?.["data-language"] ?? node.properties?.dataLanguage)
      : null;
  if (language && hasClass(node, "astro-code")) {
    return element("pre", {}, [
      codeElement({ className: [`language-${language}`] }, textContent(node)),
    ]);
  }

  return null;
}

function replaceChildren(node) {
  for (const [index, child] of (node.children ?? []).entries()) {
    const replacement = transformNode(child);
    if (replacement) {
      node.children[index] = replacement;
    } else {
      replaceChildren(child);
    }
  }
}

/** Project rendered math and highlighted code to feed-safe HTML. */
function rehypeFeedProjection() {
  return (tree) => {
    replaceChildren(tree);
  };
}

function resolveRelativeUrl(value, baseHref) {
  if (
    !value ||
    value.startsWith("#") ||
    value.startsWith("//") ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)
  ) {
    return value;
  }
  return new URL(value, baseHref).href;
}

/** Resolve root-relative and path-relative URLs before the feed leaves the site. */
function rehypeAbsoluteUrls(site) {
  const base = new URL(site);
  const baseHref = base.href.endsWith("/") ? base.href : `${base.href}/`;
  return (tree) => {
    const walk = (node) => {
      if (node.type === "element" && node.properties) {
        if (node.tagName === "a" && typeof node.properties.href === "string") {
          node.properties.href = resolveRelativeUrl(node.properties.href, baseHref);
        }
        if (node.tagName === "img" && typeof node.properties.src === "string") {
          node.properties.src = resolveRelativeUrl(node.properties.src, baseHref);
        }
      }
      for (const child of node.children ?? []) {
        walk(child);
      }
    };
    walk(tree);
  };
}

const allowedTags = sanitizeHtml.defaults.allowedTags.concat(["del", "img"]);
const headingAttributes = ["id"];
const allowedAttributes = {
  ...sanitizeHtml.defaults.allowedAttributes,
  a: [
    ...(sanitizeHtml.defaults.allowedAttributes.a ?? []),
    "rel",
    "id",
    "aria-label",
  ],
  aside: ["class", "role"],
  code: ["class"],
  li: ["id"],
  pre: ["class"],
  h1: headingAttributes,
  h2: headingAttributes,
  h3: headingAttributes,
  h4: headingAttributes,
  h5: headingAttributes,
  h6: headingAttributes,
  th: ["align", "colspan", "rowspan"],
  td: ["align", "colspan", "rowspan"],
};

const processors = new Map();

function getProcessor(site) {
  const key = site ? String(site) : "";
  if (!processors.has(key)) {
    const plugins = [rehypeFeedProjection];
    if (site) {
      plugins.push([rehypeAbsoluteUrls, site]);
    }
    processors.set(key, createMarkdownProcessor(createRenderOptions(plugins)));
  }
  return processors.get(key);
}

export async function renderRssDocument(markdown, options = {}) {
  const processor = await getProcessor(options.site);
  const rendered = await processor.render(markdown);
  return {
    html: sanitizeHtml(rendered.code, { allowedTags, allowedAttributes }),
    headings: rendered.metadata.headings,
  };
}

export async function renderRssContent(markdown, options = {}) {
  return (await renderRssDocument(markdown, options)).html;
}
