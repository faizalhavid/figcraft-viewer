import { describe, expect, test } from "bun:test";
import { ProviderToolAdapter } from "../src/adapter/ProviderToolAdapter";
import type { DesignNode } from "../src/domain/design/models";
import type { McpClientLike, McpToolCallResult } from "../src/mcp/McpClient";
import { buildPreviewHtml } from "../src/views/previewHtml";

describe("Features 3 & 4 — Visual Diff & AI Canvas Actions", () => {
  test("ProviderToolAdapter.compareDesign normalizes compare_design response", async () => {
    const fakeClient: McpClientLike = {
      connect: async () => {},
      disconnect: async () => {},
      listTools: async () => [],
      callTool: async (name, args): Promise<McpToolCallResult> => {
        expect(name).toBe("compare_design");
        expect(args?.id).toBe(5350);
        expect(args?.image).toBe("/tmp/shot.png");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                changedPercent: 4.2,
                total: 1,
                capture: { sameSize: true },
                differences: [
                  {
                    id: 5355,
                    name: "CTA Button",
                    type: "FRAME",
                    kind: "position",
                    percent: 12.5,
                    offset: { x: 0, y: 8 },
                    note: "Check top margin",
                  },
                ],
              }),
            },
          ],
        };
      },
      isConnected: () => true,
      getStderrTail: () => "",
      onClose: () => () => {},
    };

    const adapter = new ProviderToolAdapter(fakeClient, ["design_context", "compare_design"]);
    const diff = await adapter.compareDesign("5350", "/tmp/shot.png");
    expect(diff.changedPercent).toBe(4.2);
    expect(diff.sameSize).toBe(true);
    expect(diff.differences[0]?.id).toBe("5355");
    expect(diff.differences[0]?.offset?.y).toBe(8);
  });

  test("buildPreviewHtml includes Copy AI Prompt Pack and Compare Screenshot buttons", () => {
    const node: DesignNode = {
      id: "1:1",
      name: "Welcome",
      type: "FRAME",
      children: [],
      childIds: [],
    };
    const html = buildPreviewHtml({ node, nonce: "abc" });
    expect(html).toContain('id="copyPromptPackBtn"');
    expect(html).toContain('id="compareScreenshotBtn"');
  });
});
