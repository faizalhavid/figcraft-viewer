import { describe, expect, test } from "bun:test";
import type { DesignNode } from "../src/domain/design/models";
import { generateReactSnippet, toPascalCase } from "../src/domain/suggestion/reactMapper";

const sampleCard: DesignNode = {
  id: "5:1",
  name: "pricing card",
  type: "FRAME",
  layout: { layoutMode: "VERTICAL", itemSpacing: 12 },
  fills: [{ type: "SOLID", color: { r: 1, g: 1, b: 1, hex: "#FFFFFF" } }],
  childIds: ["5:2", "5:3"],
  children: [
    {
      id: "5:2",
      name: "Title",
      type: "TEXT",
      characters: "Pro Plan",
      children: [],
      childIds: [],
    },
    {
      id: "5:3",
      name: "Badge Icon",
      type: "VECTOR",
      children: [],
      childIds: [],
    },
  ],
};

describe("React/Next.js snippet generator", () => {
  test("converts node names to valid PascalCase component names", () => {
    expect(toPascalCase("pricing card")).toBe("PricingCard");
    expect(toPascalCase("123-hero")).toBe("Figcraft123Hero");
    expect(toPascalCase("   ")).toBe("FigcraftComponent");
  });

  test("generates Tailwind JSX for Next.js", () => {
    const res = generateReactSnippet(sampleCard, {
      framework: "next.js",
      styling: "tailwind",
    });

    expect(res.componentName).toBe("PricingCard");
    expect(res.code).toContain("Next.js component suggestion");
    expect(res.code).toContain("export function PricingCard()");
    expect(res.code).toContain('className="flex flex-col gap-3 bg-[#FFFFFF]"');
    expect(res.code).toContain("<p>Pro Plan</p>");
    expect(res.code).toContain('<img src="" alt="Badge Icon" />');
  });

  test("generates inline style JSX when CSS styling is selected", () => {
    const res = generateReactSnippet(sampleCard, {
      framework: "react",
      styling: "css",
    });

    expect(res.code).toContain("React component suggestion");
    expect(res.code).toContain('style={{"display":"flex"');
  });
});
