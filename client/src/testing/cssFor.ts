export const cssFor = (element: Element): string => {
  const classes = Array.from(element.classList).filter((name) => name.startsWith("css-"));
  const rules = Array.from(document.querySelectorAll("style"))
    .map((style) => style.textContent ?? "")
    .join("\n")
    .split("}");
  return rules.filter((rule) => classes.some((name) => rule.includes(`.${name}`))).join("}");
};

export const lastDeclaration = (css: string, property: string): string | undefined =>
  [...css.matchAll(new RegExp(`(?:^|[;{])${property}:([^;}]+)`, "g"))].at(-1)?.[1];
