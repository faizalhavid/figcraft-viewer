import { describe, expect, test } from "bun:test";
import type { DesignNode } from "../src/domain/design/models";
import { serializeSlicingMarkdown } from "../src/domain/slicing/markdownSerializer";
import { runDeterministicSlicing } from "../src/domain/slicing/slicingEngine";

const sampleRoot: DesignNode = {
  id: "1:1",
  name: "FeatureSection",
  type: "FRAME",
  layout: { layoutMode: "VERTICAL", itemSpacing: 16 },
  childIds: ["1:2", "1:3", "1:4", "1:5"],
  children: [
    {
      id: "1:2",
      name: "Heading",
      type: "TEXT",
      characters: "Features",
      children: [],
      childIds: [],
    },
    {
      id: "1:3",
      name: "Card A",
      type: "FRAME",
      geometry: { width: 300, height: 180 },
      children: [],
      childIds: [],
    },
    {
      id: "1:4",
      name: "Card B",
      type: "FRAME",
      geometry: { width: 300, height: 180 },
      children: [],
      childIds: [],
    },
    {
      id: "1:5",
      name: "Hero Image",
      type: "RECTANGLE",
      fills: [{ type: "IMAGE" }],
      children: [],
      childIds: [],
    },
    {
      id: "1:6",
      name: "Primary Button",
      type: "INSTANCE",
      componentId: "comp-btn",
      componentName: "Button",
      children: [],
      childIds: [],
    },
  ],
};

describe("deterministic slicing engine", () => {
  test("produces identical breakdown and Markdown for identical input", () => {
    const first = runDeterministicSlicing(sampleRoot);
    const second = runDeterministicSlicing(sampleRoot);

    expect(first).toEqual(second);
    expect(serializeSlicingMarkdown(first)).toBe(serializeSlicingMarkdown(second));
  });

  test("identifies repeated items, assets, interactive candidates, and retains source node IDs", () => {
    const breakdown = runDeterministicSlicing(sampleRoot);

    expect(breakdown.tree.role).toBe("layout-group");
    const cardA = breakdown.tree.children.find((c) => c.nodeId === "1:3");
    expect(cardA?.role).toBe("repeated-item");
    expect(cardA?.isSuggestion).toBe(true);

    expect(breakdown.assetRequirements.map((a) => a.nodeId)).toEqual(["1:5"]);
    expect(breakdown.checklist.every((item) => item.nodeId.length > 0)).toBe(true);

    const md = serializeSlicingMarkdown(breakdown);
    expect(md).toContain("# Slicing Breakdown — FeatureSection");
    expect(md).toContain("`1:1`");
    expect(md).toContain("`1:5`");
    expect(md).toContain("[repeated-item | suggestion]");
  });
});
