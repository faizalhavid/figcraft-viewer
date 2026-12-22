import type { DesignNode } from "../design/models";
import type { TokenMatch } from "./tokenMatcher";

export interface CssSuggestion {
  css: string;
  properties: Record<string, string>;
  unsupported: string[];
}

export interface CssSuggestionOptions {
  tokenMatches?: TokenMatch[];
  includeChildren?: boolean;
}

function mapAlign(value: string | undefined): string | undefined {
  switch (value) {
    case "MIN":
      return "flex-start";
    case "CENTER":
      return "center";
    case "MAX":
      return "flex-end";
    case "SPACE_BETWEEN":
      return "space-between";
    default:
      return undefined;
  }
}

function toCssClassName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "node";
}

function formatNodeCssBlock(
  node: DesignNode,
  className: string,
  props: Record<string, string>,
  unsupported: string[],
): string {
  const lines = Object.entries(props).map(([k, v]) => `  ${k}: ${v};`);
  if (unsupported.length > 0) {
    lines.push(`  /* Unsupported: ${unsupported.join(", ")} */`);
  }
  return `/* Node: ${node.name} (${node.id}) */\n.${className} {\n${lines.join("\n")}\n}`;
}

/**
 * Generates deterministic CSS suggestions from a normalized DesignNode.
 * Discloses unsupported properties without modifying any project files.
 */
export function generateCssSuggestion(
  node: DesignNode,
  options?: CssSuggestionOptions,
): CssSuggestion {
  const props: Record<string, string> = {};
  const unsupported: string[] = [...(node.unsupportedProperties ?? [])];
  const tokenByMatch = new Map<string, TokenMatch>();
  for (const m of options?.tokenMatches ?? []) {
    if (!tokenByMatch.has(m.matchedOn)) {
      tokenByMatch.set(m.matchedOn, m);
    }
  }
  const withToken = (matchedOn: string, fallback: string): string => {
    const match = tokenByMatch.get(matchedOn);
    return match ? `var(${match.cssVar}, ${fallback})` : fallback;
  };

  if (node.layout?.layoutMode === "HORIZONTAL" || node.layout?.layoutMode === "VERTICAL") {
    props.display = "flex";
    props["flex-direction"] = node.layout.layoutMode === "HORIZONTAL" ? "row" : "column";
    const justify = mapAlign(node.layout.primaryAxisAlign);
    const align = mapAlign(node.layout.counterAxisAlign);
    if (justify) props["justify-content"] = justify;
    if (align) props["align-items"] = align;
    if (node.layout.itemSpacing !== undefined) {
      props.gap = withToken("itemSpacing", `${node.layout.itemSpacing}px`);
    }
  } else if (node.layout?.layoutMode === "NONE") {
    unsupported.push("Freeform positioning (layoutMode: NONE) not auto-mapped to flex/grid");
  }

  if (node.layout?.padding) {
    const p = node.layout.padding;
    props.padding = `${p.top ?? 0}px ${p.right ?? 0}px ${p.bottom ?? 0}px ${p.left ?? 0}px`;
  }

  if (node.geometry?.width !== undefined) props.width = `${node.geometry.width}px`;
  if (node.geometry?.height !== undefined) props.height = `${node.geometry.height}px`;

  const opacity = node.opacity ?? node.geometry?.opacity;
  if (opacity !== undefined && opacity < 1) {
    props.opacity = String(opacity);
  }

  if (node.fills && node.fills.length > 0) {
    const visibleFill = node.fills.find((f) => f.visible !== false);
    if (visibleFill) {
      if (visibleFill.type === "SOLID" && visibleFill.color?.hex) {
        const colorVal = withToken("fill", visibleFill.color.hex);
        if (node.type === "TEXT") {
          props.color = colorVal;
        } else {
          props["background-color"] = colorVal;
        }
      } else {
        unsupported.push(`Fill type "${visibleFill.type}"`);
      }
    }
  }

  if (node.strokes && node.strokes.length > 0) {
    const stroke = node.strokes.find((s) => s.visible !== false);
    if (stroke && stroke.color?.hex) {
      props.border = `${stroke.weight ?? 1}px solid ${withToken("stroke", stroke.color.hex)}`;
    } else if (stroke) {
      unsupported.push(`Stroke type "${stroke.type}"`);
    }
  }

  if (node.cornerRadius !== undefined) {
    props["border-radius"] = Array.isArray(node.cornerRadius)
      ? node.cornerRadius.map((r) => `${r}px`).join(" ")
      : withToken("cornerRadius", `${node.cornerRadius}px`);
  }

  if (node.effects && node.effects.length > 0) {
    const shadows: string[] = [];
    for (const effect of node.effects) {
      if (effect.visible === false) continue;
      if (effect.type === "DROP_SHADOW" || effect.type === "INNER_SHADOW") {
        const x = effect.offset?.x ?? 0;
        const y = effect.offset?.y ?? 4;
        const blur = effect.radius ?? 8;
        const color = effect.color?.hex ?? "rgba(0, 0, 0, 0.15)";
        const prefix = effect.type === "INNER_SHADOW" ? "inset " : "";
        shadows.push(`${prefix}${x}px ${y}px ${blur}px ${color}`);
      } else {
        unsupported.push(`Effect type "${effect.type}"`);
      }
    }
    if (shadows.length > 0) {
      props["box-shadow"] = shadows.join(", ");
    }
  }

  if (node.typography) {
    const t = node.typography;
    if (t.fontFamily) props["font-family"] = `"${t.fontFamily}", sans-serif`;
    if (t.fontSize !== undefined) props["font-size"] = `${t.fontSize}px`;
    if (t.fontWeight !== undefined) props["font-weight"] = String(t.fontWeight);
    if (t.lineHeight !== undefined) {
      props["line-height"] =
        typeof t.lineHeight === "number" ? `${t.lineHeight}px` : String(t.lineHeight);
    }
    if (t.letterSpacing !== undefined) props["letter-spacing"] = `${t.letterSpacing}px`;
    if (t.textAlignHorizontal) {
      props["text-align"] = t.textAlignHorizontal.toLowerCase();
    }
  }

  const rootBlock = formatNodeCssBlock(node, "node", props, unsupported);
  if (!options?.includeChildren || node.children.length === 0) {
    return { css: rootBlock, properties: props, unsupported };
  }

  const blocks = [rootBlock];
  const seenClasses = new Set<string>(["node"]);
  const walkChildren = (children: DesignNode[], depth: number): void => {
    if (depth > 4) return;
    for (const child of children) {
      const childRes = generateCssSuggestion(child, { tokenMatches: options.tokenMatches });
      let cls = toCssClassName(child.name);
      if (seenClasses.has(cls)) {
        cls = `${cls}-${child.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      }
      seenClasses.add(cls);
      if (Object.keys(childRes.properties).length > 0 || childRes.unsupported.length > 0) {
        blocks.push(formatNodeCssBlock(child, cls, childRes.properties, childRes.unsupported));
      }
      if (child.children.length > 0) {
        walkChildren(child.children, depth + 1);
      }
    }
  };
  walkChildren(node.children, 1);

  return { css: blocks.join("\n\n"), properties: props, unsupported };
}
