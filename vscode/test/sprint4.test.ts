import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";
import * as core from "../src/core";
import type { DesignNode } from "../src/domain/design/models";

const richNode: DesignNode = {
  id: "30:1",
  name: "Action Button",
  type: "FRAME",
  opacity: 0.75,
  cornerRadius: 6,
  layout: { layoutMode: "HORIZONTAL", itemSpacing: 8 },
  fills: [{ type: "SOLID", color: { r: 0.145, g: 0.388, b: 0.922, a: 1, hex: "#2563EB" } }],
  strokes: [
    {
      type: "SOLID",
      weight: 1,
      color: { r: 0.059, g: 0.09, b: 0.165, a: 1, hex: "#0F172A" },
    },
  ],
  effects: [
    { type: "DROP_SHADOW", offset: { x: 0, y: 4 }, radius: 12 },
    { type: "INNER_SHADOW", offset: { x: 0, y: 1 }, radius: 2 },
  ],
  typography: {
    fontFamily: "Inter",
    fontSize: 14,
    fontWeight: 600,
    textAlignHorizontal: "CENTER",
  },
  children: [],
};

describe("Sprint 4 — High-fidelity CSS/Tailwind, Checklist & Core Barrel", () => {
  test("generateCssSuggestion substitutes matched tokens and combines drop + inner shadows", () => {
    const css = core.generateCssSuggestion(richNode, {
      tokenMatches: [
        {
          tokenName: "color-primary",
          cssVar: "--color-primary",
          value: "#2563eb",
          sourceFile: "src/styles/tokens.css",
          matchedOn: "fill",
        },
        {
          tokenName: "radius-md",
          cssVar: "--radius-md",
          value: "6px",
          sourceFile: "src/styles/tokens.css",
          matchedOn: "cornerRadius",
        },
      ],
    });

    expect(css.properties["background-color"]).toBe("var(--color-primary, #2563EB)");
    expect(css.properties["border-radius"]).toBe("var(--radius-md, 6px)");
    expect(css.properties["box-shadow"]).toContain("0px 4px 12px");
    expect(css.properties["box-shadow"]).toContain("inset 0px 1px 2px");
  });

  test("generateTailwindSuggestion maps rounded-md, border, opacity-75, shadow-md, and text-center", () => {
    const tw = core.generateTailwindSuggestion(richNode);
    expect(tw.classes).toContain("rounded-md");
    expect(tw.classes).toContain("border");
    expect(tw.classes).toContain("opacity-75");
    expect(tw.classes).toContain("shadow-md");
    expect(tw.classes).toContain("text-center");
    expect(tw.classes).toContain("font-semibold");
  });

  test("FigcraftState.toggleChecklistItem updates Markdown checklist markers", () => {
    const state = new core.FigcraftState();
    const breakdown = core.runDeterministicSlicing(richNode);
    state.setSlicingBreakdown(breakdown);
    const firstId = breakdown.checklist[0]?.id;
    expect(firstId).toBeDefined();

    state.toggleChecklistItem(firstId!);
    const md = core.serializeSlicingMarkdown(breakdown, {
      completedChecklistIds: state.completedChecklistIds,
    });
    expect(md).toContain(`- [x] ${firstId}:`);
  });

  test("core barrel exports pure modules without vscode dependency", () => {
    const coreIndex = fs.readFileSync(
      path.resolve(import.meta.dir, "../src/core/index.ts"),
      "utf8",
    );
    expect(coreIndex).not.toContain('from "vscode"');
    expect(typeof core.runDeterministicSlicing).toBe("function");
    expect(typeof core.parseWorkspaceTokens).toBe("function");
  });
});
