import { describe, expect, test } from "bun:test";
import type { DesignNode } from "../src/domain/design/models";
import { buildPreviewHtml, escapeHtml } from "../src/views/previewHtml";

describe("Companion Webview HTML builder", () => {
  test("escapes HTML special characters", () => {
    expect(escapeHtml('<script>"alert"</script>')).toBe("&lt;script&gt;&quot;alert&quot;&lt;/script&gt;");
  });

  test("renders CSP, swatches, CSS, Tailwind, and React snippets", () => {
    const node: DesignNode = {
      id: "9:1",
      name: "Hero <Card>",
      type: "FRAME",
      geometry: { width: 400, height: 240 },
      layout: { layoutMode: "VERTICAL", itemSpacing: 8 },
      fills: [{ type: "SOLID", color: { r: 0.2, g: 0.4, b: 0.8, hex: "#3366CC" } }],
      children: [],
      childIds: [],
    };

    const html = buildPreviewHtml({
      node,
      imageBase64: "YWJj",
      framework: "next.js",
      styling: "tailwind",
      nonce: "test-nonce-123",
    });

    expect(html).toContain("nonce-test-nonce-123");
    expect(html).toContain("Hero &lt;Card&gt;");
    expect(html).toContain("data:image/png;base64,YWJj");
    expect(html).toContain("#3366CC");
    expect(html).toContain("flex-direction: column;");
    expect(html).toContain("flex flex-col gap-2");
    expect(html).toContain("export function HeroCard()");
  });

  test("renders interactive canvas SVG layer overlays, zoom controls, and mobile block", () => {
    const child: DesignNode = {
      id: "9:2",
      name: "CTA Button",
      type: "FRAME",
      geometry: { x: 120, y: 230, width: 160, height: 44 },
      children: [],
      childIds: [],
    };
    const root: DesignNode = {
      id: "9:1",
      name: "Screen",
      type: "FRAME",
      geometry: { x: 100, y: 200, width: 390, height: 844 },
      children: [child],
      childIds: ["9:2"],
    };

    const html = buildPreviewHtml({
      node: child,
      canvasRoot: root,
      imageBase64: "YWJj",
      mobileTarget: "jetpack-compose",
      nonce: "nonce-456",
    });

    expect(html).toContain('viewBox="0 0 390 844"');
    expect(html).toContain('data-node-id="9:2"');
    expect(html).toContain('x="20" y="30" width="160" height="44"');
    expect(html).toContain('class="layer-box selected"');
    expect(html).toContain('id="zoomFitBtn"');
    expect(html).toContain('id="exportFormatSelect"');
    expect(html).toContain('id="exportAssetBtn"');
    expect(html).toContain('id="selectRootBtn"');
    expect(html).toContain("Mobile (jetpack-compose)");
  });
});
