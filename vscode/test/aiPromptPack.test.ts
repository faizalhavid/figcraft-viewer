import { describe, expect, test } from "bun:test";
import * as path from "node:path";
import * as core from "../src/core";
import type { DesignNode } from "../src/domain/design/models";

describe("Features 1 & 2 — Component Scanner & AI Implementation Brief", () => {
  test("scanWorkspaceComponents discovers Button.tsx and its props in example workspace", () => {
    const exampleDir = path.resolve(import.meta.dir, "../examples/nextjs-tailwind-demo");
    const components = core.scanWorkspaceComponents(exampleDir, ["src/components"]);
    expect(components.some((c) => c.name === "Button" && c.filePath === "src/components/Button.tsx")).toBe(true);
    const btn = components.find((c) => c.name === "Button");
    expect(btn?.propsSummary).toContain("label: string");
  });

  test("buildAiPromptPack combines framework, existing components, tokens, assets, and slicing", () => {
    const exampleDir = path.resolve(import.meta.dir, "../examples/nextjs-tailwind-demo");
    const profile = core.detectWorkspaceProfile(exampleDir);
    const existingComponents = core.scanWorkspaceComponents(exampleDir, profile.componentDirs);
    const tokens = core.parseWorkspaceTokens(exampleDir, profile.tokenFiles);

    const node: DesignNode = {
      id: "50:1",
      name: "Auth Card",
      type: "FRAME",
      cornerRadius: 6,
      geometry: { width: 350, height: 220 },
      layout: { layoutMode: "VERTICAL", itemSpacing: 12 },
      fills: [{ type: "SOLID", color: { r: 0.145, g: 0.388, b: 0.922, a: 1, hex: "#2563EB" } }],
      children: [
        {
          id: "50:2",
          name: "Create free account",
          type: "TEXT",
          characters: "Create free account",
          children: [],
          childIds: [],
        },
      ],
      childIds: ["50:2"],
    };

    const tokenMatches = core.matchNodeToTokens(node, tokens);
    const pack = core.buildAiPromptPack({
      node,
      workspaceProfile: profile,
      existingComponents,
      tokenMatches,
      exportedAssets: [{ id: "50:3", name: "logo.svg", format: "SVG", path: "public/assets/logo.svg" }],
    });

    expect(pack).toContain("# AI Implementation Brief — Auth Card (`50:1`)");
    expect(pack).toContain("`next.js`");
    expect(pack).toContain("**Button** (`src/components/Button.tsx`)");
    expect(pack).toContain("`--color-primary` = `#2563eb`");
    expect(pack).toContain("`public/assets/logo.svg`");
    expect(pack).toContain("Create free account");
  });
});
