const CALLOUT_TYPES = {
  NOTE: { id: "note", title: "说明" },
  TIP: { id: "tip", title: "提示" },
  IMPORTANT: { id: "important", title: "重要" },
  WARNING: { id: "warning", title: "注意" },
  CAUTION: { id: "caution", title: "警告" },
};

// GitHub alert syntax: marker alone on the first line, uppercase type.
const MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]*\r?\n|$)/;

function rawSourceStartsWithMarker(file, node) {
  const source = file?.value;
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  if (typeof source !== "string" || typeof start !== "number" || typeof end !== "number") {
    return true;
  }
  // Reject escaped markers such as `\[!TIP]`: mdast text no longer contains
  // the backslash, so check the original source as well.
  return MARKER.test(source.slice(start, end));
}

function transformBlockquote(node, file) {
  const firstBlock = node.children?.[0];
  if (!firstBlock || firstBlock.type !== "paragraph") {
    return;
  }

  const firstInline = firstBlock.children?.[0];
  if (!firstInline || firstInline.type !== "text") {
    return;
  }

  const match = MARKER.exec(firstInline.value);
  if (!match || !rawSourceStartsWithMarker(file, firstInline)) {
    return;
  }

  const type = CALLOUT_TYPES[match[1]];
  const remainder = firstInline.value.slice(match[0].length);
  if (remainder) {
    firstInline.value = remainder;
  } else {
    firstBlock.children.shift();
  }
  if (firstBlock.children.length === 0) {
    node.children.shift();
  }

  node.children.unshift({
    type: "paragraph",
    data: {
      hName: "p",
      hProperties: { className: ["callout-title"] },
    },
    children: [{ type: "text", value: type.title }],
  });

  const existingProperties = node.data?.hProperties ?? {};
  node.data = {
    ...(node.data ?? {}),
    hName: "aside",
    hProperties: {
      ...existingProperties,
      className: ["callout", `callout--${type.id}`],
      "data-callout": type.id,
      role: "note",
    },
  };
}

function visitBlockquotes(node, file) {
  if (node.type === "blockquote") {
    transformBlockquote(node, file);
  }
  for (const child of node.children ?? []) {
    visitBlockquotes(child, file);
  }
}

/** Convert GitHub alerts (`> [!NOTE]`) into semantic aside callouts. */
export function remarkCallouts() {
  return (tree, file) => {
    visitBlockquotes(tree, file);
  };
}
