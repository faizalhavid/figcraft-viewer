import { describe, expect, test } from "bun:test";
import * as core from "../src/core";
import type { DesignNode } from "../src/domain/design/models";
import type { McpClientLike, McpToolCallResult } from "../src/mcp/McpClient";
import { buildPreviewHtml } from "../src/views/previewHtml";

describe("Features 6, 7 & 8 — .fig Converter, Prototype Mode & Design System", () => {
  test("figConverter builds output path and convert args", () => {
    expect(core.defaultFigcraftOutputPath("/designs/App.fig")).toBe("/designs/App.figcraft");
    expect(core.buildConvertArgs("/designs/App.fig", "/designs/App.figcraft")).toEqual([
      "convert",
      "/designs/App.fig",
      "/designs/App.figcraft",
    ]);
  });

  test("buildPreviewHtml renders Prototype Mode hotspots and Back button", () => {
    const btn: DesignNode = {
      id: "60:2",
      name: "Next Screen",
      type: "FRAME",
      geometry: { x: 20, y: 100, width: 200, height: 48 },
      reactions: [{ trigger: "ON_CLICK", action: "NAVIGATE", destinationId: "60:9" }],
      children: [],
      childIds: [],
    };
    const root: DesignNode = {
      id: "60:1",
      name: "Welcome",
      type: "FRAME",
      geometry: { x: 0, y: 0, width: 390, height: 844 },
      children: [btn],
      childIds: ["60:2"],
    };

    const html = buildPreviewHtml({
      node: root,
      canvasRoot: root,
      imageBase64: "YWJj",
      prototypeMode: true,
      canGoBack: true,
      nonce: "p1",
    });

    expect(html).toContain("Prototype: ON (1)");
    expect(html).toContain('id="protoBackBtn"');
    expect(html).toContain('data-dest-id="60:9"');
    expect(html).toContain("layer-box hotspot");
  });

  test("ProviderToolAdapter normalizes storytold interactions with dest", async () => {
    const fakeClient: McpClientLike = {
      connect: async () => {},
      disconnect: async () => {},
      listTools: async () => [],
      callTool: async (): Promise<McpToolCallResult> => ({
        content: [
          {
            type: "text",
            text: JSON.stringify({
              nodes: [
                {
                  id: 100,
                  name: "Sign In",
                  type: "FRAME",
                  explicit: {
                    interactions: [
                      {
                        trigger: { type: "onClick" },
                        action: { type: "navigate", dest: 200 },
                      },
                    ],
                  },
                  children: [],
                },
              ],
            }),
          },
        ],
      }),
      isConnected: () => true,
      getStderrTail: () => "",
      onClose: () => () => {},
    };

    const adapter = new core.ProviderToolAdapter(fakeClient, ["design_context"]);
    const node = await adapter.getNode("100");
    expect(node.reactions?.[0]?.destinationId).toBe("200");
    expect(node.reactions?.[0]?.action).toBe("navigate");
  });

  test("ProviderToolAdapter.getDesignSystem extracts variables, styles, and fonts", async () => {
    const fakeClient: McpClientLike = {
      connect: async () => {},
      disconnect: async () => {},
      listTools: async () => [],
      callTool: async (): Promise<McpToolCallResult> => ({
        content: [
          {
            type: "text",
            text: JSON.stringify({
              variables: {
                v1: { name: "brand/primary", collection: "Theme", type: "COLOR", resolved: "#15382B" },
              },
              styles: {
                s1: { name: "Heading/H1", type: "TEXT" },
              },
              fonts: [{ family: "Inter", styles: ["Regular", "Bold"], installed: true }],
              nodes: [],
            }),
          },
        ],
      }),
      isConnected: () => true,
      getStderrTail: () => "",
      onClose: () => () => {},
    };

    const adapter = new core.ProviderToolAdapter(fakeClient, ["design_context"]);
    const ds = await adapter.getDesignSystem();
    expect(ds.variables[0]?.name).toBe("brand/primary");
    expect(ds.styles[0]?.name).toBe("Heading/H1");
    expect(ds.fonts[0]?.family).toBe("Inter");
    expect(ds.fonts[0]?.installed).toBe(true);
  });
});
