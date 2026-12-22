import { describe, expect, test } from "bun:test";
import type { DesignNode } from "../src/domain/design/models";
import { generateCssSuggestion } from "../src/domain/suggestion/cssMapper";
import { generateTailwindSuggestion } from "../src/domain/suggestion/tailwindMapper";

const cardNode: DesignNode = {
  id: "10:2",
  name: "PricingCard",
  type: "FRAME",
  children: [],
  childIds: [],
  geometry: { width: 320, height: 200 },
  layout: {
    layoutMode: "VERTICAL",
    primaryAxisAlign: "SPACE_BETWEEN",
    counterAxisAlign: "CENTER",
    itemSpacing: 16,
    padding: { top: 24, right: 24, bottom: 24, left: 24 },
  },
  fills: [{ type: "SOLID", color: { r: 1, g: 1, b: 1, hex: "#FFFFFF" } }],
  cornerRadius: 8,
};

describe("code suggestion mappers", () => {
  test("generates CSS from layout, spacing, color, and radius", () => {
    const res = generateCssSuggestion(cardNode);
    expect(res.properties.display).toBe("flex");
    expect(res.properties["flex-direction"]).toBe("column");
    expect(res.properties["justify-content"]).toBe("space-between");
    expect(res.properties["align-items"]).toBe("center");
    expect(res.properties.gap).toBe("16px");
    expect(res.properties.padding).toBe("24px 24px 24px 24px");
    expect(res.properties["background-color"]).toBe("#FFFFFF");
    expect(res.properties["border-radius"]).toBe("8px");
    expect(res.unsupported).toEqual([]);
  });

  test("discloses unsupported fill and freeform layoutMode", () => {
    const gradientNode: DesignNode = {
      id: "10:3",
      name: "Banner",
      type: "FRAME",
      children: [],
      childIds: [],
      layout: { layoutMode: "NONE" },
      fills: [{ type: "GRADIENT_LINEAR" }],
    };

    const res = generateCssSuggestion(gradientNode);
    expect(res.unsupported.length).toBe(2);
    expect(res.css).toContain("Unsupported:");
  });

  test("generates Tailwind classes and flags arbitrary values", () => {
    const res = generateTailwindSuggestion(cardNode);
    expect(res.classes).toContain("flex");
    expect(res.classes).toContain("flex-col");
    expect(res.classes).toContain("justify-between");
    expect(res.classes).toContain("items-center");
    expect(res.classes).toContain("gap-4");
    expect(res.classes).toContain("p-6");
    expect(res.classes).toContain("rounded-lg");
    expect(res.arbitraryClasses).toContain("w-[320px]");
    expect(res.arbitraryClasses).toContain("bg-[#FFFFFF]");
  });
});
