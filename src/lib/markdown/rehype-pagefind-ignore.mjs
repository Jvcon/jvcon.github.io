function classList(node) {
  const value = node.properties?.className ?? node.properties?.class;
  if (Array.isArray(value)) {
    return value.map(String);
  }
  return typeof value === "string" ? value.split(/\s+/).filter(Boolean) : [];
}

function hasClass(node, name) {
  return classList(node).includes(name);
}

function markIgnored(node) {
  node.properties = {
    ...(node.properties ?? {}),
    dataPagefindIgnore: "",
  };
}

function isFootnoteBackref(node) {
  const properties = node.properties ?? {};
  return (
    properties.dataFootnoteBackref !== undefined ||
    properties["data-footnote-backref"] !== undefined ||
    hasClass(node, "data-footnote-backref")
  );
}

function shouldIgnore(node) {
  if (node.tagName === "span" && hasClass(node, "katex")) {
    return true;
  }
  if (
    node.tagName === "pre" &&
    (hasClass(node, "mermaid") ||
      node.properties?.["data-language"] === "mermaid" ||
      node.properties?.dataLanguage === "mermaid")
  ) {
    return true;
  }
  return node.tagName === "a" && isFootnoteBackref(node);
}

/**
 * Mark rendered-only or duplicate content so Pagefind indexes the page prose
 * instead of KaTeX's dual markup, diagram source, or footnote backref glyphs.
 */
export function rehypePagefindIgnore() {
  return (tree) => {
    const walk = (node) => {
      if (node.type === "element" && shouldIgnore(node)) {
        markIgnored(node);
      }
      // astro-mermaid emits a raw <pre class="mermaid"> node before rehypeRaw
      // parses it, so mark that generated opening tag as well.
      if (
        node.type === "raw" &&
        typeof node.value === "string" &&
        /^<pre\b[^>]*class="mermaid"/.test(node.value.trimStart()) &&
        !node.value.includes("data-pagefind-ignore")
      ) {
        node.value = node.value.replace(
          /(<pre\b[^>]*class="mermaid"[^>]*)(>)/,
          "$1 data-pagefind-ignore$2",
        );
      }
      for (const child of node.children ?? []) {
        walk(child);
      }
    };
    walk(tree);
  };
}
