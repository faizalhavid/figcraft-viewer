import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { DesignNode } from "../src/domain/design/models";
import { matchNodeToTokens, parseWorkspaceTokens } from "../src/domain/suggestion/tokenMatcher";
import { buildPreviewHtml } from "../src/views/previewHtml";

const sampleNode: DesignNode = {
  id: "20:1",
  name: "Primary CTA",
  type: "FRAME",
  cornerRadius: 6,
  layout: { layoutMode: "HORIZONTAL", itemSpacing: 8 },
  fills: [{ type: "SOLID", color: { r: 0.145, g: 0.388, b: 0.922, a: 1, hex: "#2563EB" } }],
  children: [],
};

describe("Sprint 3 — Design Token Sync & Interactive Preview", () => {
  test("parseWorkspaceTokens reads CSS custom properties from example workspace", () => {
    const exampleDir = path.resolve(import.meta.dir, "../examples/nextjs-tailwind-demo");
    const tokens = parseWorkspaceTokens(exampleDir, ["src/styles/tokens.css"]);
    expect(tokens.some((t) => t.cssVar === "--color-primary" && t.value === "#2563eb")).toBe(true);
    expect(tokens.some((t) => t.cssVar === "--radius-md" && t.value === "6px")).toBe(true);
  });

  test("parseWorkspaceTokens reads nested JSON tokens and matches node properties", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "figcraft-s3-"));
    try {
      fs.writeFileSync(
        path.join(dir, "tokens.json"),
        JSON.stringify({
          color: { primary: { value: "#2563eb" } },
          spacing: { sm: "8px" },
        }),
        "utf8",
      );
      const tokens = parseWorkspaceTokens(dir, ["tokens.json"]);
      const matches = matchNodeToTokens(sampleNode, tokens);
      expect(matches.some((m) => m.cssVar === "--color-primary" && m.matchedOn === "fill")).toBe(true);
      expect(matches.some((m) => m.cssVar === "--spacing-sm" && m.matchedOn === "itemSpacing")).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("buildPreviewHtml includes interactive styling toggle, save component button, and matched tokens", () => {
    const exampleDir = path.resolve(import.meta.dir, "../examples/nextjs-tailwind-demo");
    const tokens = parseWorkspaceTokens(exampleDir, ["src/styles/tokens.css"]);
    const tokenMatches = matchNodeToTokens(sampleNode, tokens);

    const html = buildPreviewHtml({
      node: sampleNode,
      framework: "next.js",
      styling: "tailwind",
      tokenMatches,
      nonce: "test-nonce-123",
    });

    expect(html).toContain('id="toggleStylingBtn"');
    expect(html).toContain('id="saveComponentBtn"');
    expect(html).toContain("Matched Workspace Tokens:");
    expect(html).toContain("--color-primary");
  });
});
