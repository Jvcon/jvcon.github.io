/**
 * Wrap tables in a keyboard-focusable scroll container so wide tables can be
 * panned on small screens without changing the table element's display type.
 */
export function rehypeTableScroll() {
  return (tree) => {
    const walk = (node) => {
      if (!Array.isArray(node.children)) {
        return;
      }
      for (let index = 0; index < node.children.length; index += 1) {
        const child = node.children[index];
        if (child.type === "element" && child.tagName === "table") {
          node.children[index] = {
            type: "element",
            tagName: "div",
            properties: {
              className: ["table-scroll"],
              tabIndex: 0,
            },
            children: [child],
          };
        } else {
          walk(child);
        }
      }
    };
    walk(tree);
  };
}
