import type { DesignNode } from "../design/models";
import { generateCssSuggestion } from "./cssMapper";

export interface TailwindSuggestion {
  classes: string[];
  arbitraryClasses: string[];
  unsupported: string[];
  classString: string;
}

const PX_TO_TW_SCALE: Record<number, string> = {
  0: "0",
  2: "0.5",
  4: "1",
  6: "1.5",
  8: "2",
  10: "2.5",
  12: "3",
  14: "3.5",
  16: "4",
  20: "5",
  24: "6",
  28: "7",
  32: "8",
  36: "9",
  40: "10",
  44: "11",
  48: "12",
  56: "14",
  64: "16",
};

function mapSpacing(prefix: string, px: number): { cls: string; arbitrary: boolean } {
  const token = PX_TO_TW_SCALE[px];
  if (token !== undefined) {
    return { cls: `${prefix}-${token}`, arbitrary: false };
  }
  return { cls: `${prefix}-[${px}px]`, arbitrary: true };
}

/**
 * Generates deterministic Tailwind utility suggestions from a DesignNode.
 */
export function generateTailwindSuggestion(node: DesignNode): TailwindSuggestion {
  const classes: string[] = [];
  const arbitraryClasses: string[] = [];
  const { unsupported } = generateCssSuggestion(node);

  const push = (cls: string, arbitrary = false): void => {
    classes.push(cls);
    if (arbitrary) arbitraryClasses.push(cls);
  };

  if (node.layout?.layoutMode === "HORIZONTAL") {
    push("flex");
    push("flex-row");
  } else if (node.layout?.layoutMode === "VERTICAL") {
    push("flex");
    push("flex-col");
  }

  if (node.layout?.primaryAxisAlign === "CENTER") push("justify-center");
  else if (node.layout?.primaryAxisAlign === "MAX") push("justify-end");
  else if (node.layout?.primaryAxisAlign === "SPACE_BETWEEN") push("justify-between");

  if (node.layout?.counterAxisAlign === "CENTER") push("items-center");
  else if (node.layout?.counterAxisAlign === "MAX") push("items-end");

  if (node.layout?.itemSpacing !== undefined) {
    const gap = mapSpacing("gap", node.layout.itemSpacing);
    push(gap.cls, gap.arbitrary);
  }

  if (node.layout?.padding) {
    const { top = 0, right = 0, bottom = 0, left = 0 } = node.layout.padding;
    if (top === right && right === bottom && bottom === left && top > 0) {
      const p = mapSpacing("p", top);
      push(p.cls, p.arbitrary);
    } else {
      if (top === bottom && top > 0) {
        const py = mapSpacing("py", top);
        push(py.cls, py.arbitrary);
      } else {
        if (top > 0) {
          const pt = mapSpacing("pt", top);
          push(pt.cls, pt.arbitrary);
        }
        if (bottom > 0) {
          const pb = mapSpacing("pb", bottom);
          push(pb.cls, pb.arbitrary);
        }
      }
      if (left === right && left > 0) {
        const px = mapSpacing("px", left);
        push(px.cls, px.arbitrary);
      } else {
        if (left > 0) {
          const pl = mapSpacing("pl", left);
          push(pl.cls, pl.arbitrary);
        }
        if (right > 0) {
          const pr = mapSpacing("pr", right);
          push(pr.cls, pr.arbitrary);
        }
      }
    }
  }

  if (node.geometry?.width !== undefined) {
    const w = mapSpacing("w", node.geometry.width);
    push(w.cls, w.arbitrary);
  }
  if (node.geometry?.height !== undefined) {
    const h = mapSpacing("h", node.geometry.height);
    push(h.cls, h.arbitrary);
  }

  const visibleFill = node.fills?.find((f) => f.visible !== false);
  if (visibleFill?.type === "SOLID" && visibleFill.color?.hex) {
    const prefix = node.type === "TEXT" ? "text" : "bg";
    push(`${prefix}-[${visibleFill.color.hex}]`, true);
  }

  if (typeof node.cornerRadius === "number" && node.cornerRadius > 0) {
    if (node.cornerRadius === 2) push("rounded-sm");
    else if (node.cornerRadius === 4) push("rounded");
    else if (node.cornerRadius === 6) push("rounded-md");
    else if (node.cornerRadius === 8) push("rounded-lg");
    else if (node.cornerRadius === 12) push("rounded-xl");
    else if (node.cornerRadius === 16) push("rounded-2xl");
    else if (node.cornerRadius >= 9999) push("rounded-full");
    else push(`rounded-[${node.cornerRadius}px]`, true);
  }

  const visibleStroke = node.strokes?.find((s) => s.visible !== false);
  if (visibleStroke?.color?.hex) {
    push("border");
    push(`border-[${visibleStroke.color.hex}]`, true);
  }

  const opacity = node.opacity ?? node.geometry?.opacity;
  if (opacity !== undefined && opacity < 1) {
    const pct = Math.round(opacity * 100);
    if (pct === 0 || pct === 25 || pct === 50 || pct === 75) {
      push(`opacity-${pct}`);
    } else {
      push(`opacity-[${opacity}]`, true);
    }
  }

  if (node.effects?.some((e) => e.visible !== false && e.type === "DROP_SHADOW")) {
    push("shadow-md");
  }

  if (node.typography?.fontSize !== undefined) {
    push(`text-[${node.typography.fontSize}px]`, true);
  }
  if (node.typography?.fontWeight !== undefined) {
    const weight = String(node.typography.fontWeight);
    if (weight === "700") push("font-bold");
    else if (weight === "600") push("font-semibold");
    else if (weight === "500") push("font-medium");
    else if (weight === "400") push("font-normal");
    else push(`font-[${weight}]`, true);
  }
  if (node.typography?.textAlignHorizontal) {
    const align = node.typography.textAlignHorizontal.toLowerCase();
    if (align === "left" || align === "center" || align === "right" || align === "justify") {
      push(`text-${align}`);
    }
  }

  return {
    classes,
    arbitraryClasses,
    unsupported,
    classString: classes.join(" "),
  };
}
