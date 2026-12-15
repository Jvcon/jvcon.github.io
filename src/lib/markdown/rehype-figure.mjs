function isWhitespaceText(node) {
  return node.type === "text" && node.value.trim() === "";
}

function isImageOnlyParagraph(node) {
  if (!node.children || node.children.length === 0) {
    return false;
  }
  const meaningful = node.children.filter((child) => !isWhitespaceText(child));
  return (
    meaningful.length > 0 &&
    meaningful.every((child) => child.type === "element" && child.tagName === "img")
  );
}

function buildFigure(image, className) {
  const properties = image.properties ?? {};
  const title = typeof properties.title === "string" ? properties.title.trim() : "";
  const children = [
    {
      ...image,
      properties: { ...properties },
    },
  ];

  if (title) {
    children.push({
      type: "element",
      tagName: "figcaption",
      properties: {},
      children: [{ type: "text", value: title }],
    });
  }

  return {
    type: "element",
    tagName: "figure",
    properties: { className: [className] },
    children,
  };
}

function walk(node, transform) {
  if (!Array.isArray(node.children)) {
    return;
  }
  for (let index = 0; index < node.children.length; index += 1) {
    const child = node.children[index];
    if (child.type === "element" && child.tagName === "p" && isImageOnlyParagraph(child)) {
      const images = child.children.filter(
        (candidate) => candidate.type === "element" && candidate.tagName === "img",
      );
      const figures = images.map((image) => buildFigure(image, transform.className));
      node.children[index] =
        figures.length === 1
          ? figures[0]
          : {
              type: "element",
              tagName: "div",
              properties: { className: [`${transform.className}-container`] },
              children: figures,
            };
      continue;
    }
    walk(child, transform);
  }
}

/**
 * Wrap standalone images in figures, keeping alt text on the image and using
 * an explicit Markdown title as the visible caption.
 */
export function rehypeFigure(option = {}) {
  const state = { className: option.className || "rehype-figure" };
  return (tree) => {
    walk(tree, state);
  };
}
