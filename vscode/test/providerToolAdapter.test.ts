import { describe, expect, test } from "bun:test";
import { ProviderToolAdapter, rgbaToHex } from "../src/adapter/ProviderToolAdapter";
import type { McpClientLike, McpToolCallResult, McpToolInfo } from "../src/mcp/McpClient";

class StubMcpClient implements McpClientLike {
  public calls: Array<{ name: string; args: Record<string, unknown> }> = [];

  constructor(private readonly responses: Record<string, unknown>) {}

  async connect(): Promise<void> {}
  async disconnect(): Promise<void> {}
  async listTools(): Promise<McpToolInfo[]> {
    return [];
  }

  async callTool(name: string, args: Record<string, unknown> = {}): Promise<McpToolCallResult> {
    this.calls.push({ name, args });
    const payload = this.responses[name] ?? {};
    return {
      content: [{ type: "text", text: JSON.stringify(payload) }],
    };
  }

  isConnected(): boolean {
    return true;
  }

  getStderrTail(): string {
    return "";
  }

  onClose(): () => void {
    return () => {};
  }
}

describe("ProviderToolAdapter", () => {
  test("converts RGBA 0..1 colors to hex", () => {
    expect(rgbaToHex({ r: 1, g: 0.5, b: 0 })).toBe("#FF8000");
    expect(rgbaToHex({ r: 0, g: 0, b: 0, a: 0.5 })).toBe("#00000080");
  });

  test("normalizes get_current_page into DesignPage and DesignNode tree", async () => {
    const client = new StubMcpClient({
      get_current_page: {
        id: "0:1",
        name: "Landing",
        children: [
          {
            id: "1:2",
            name: "Hero",
            type: "FRAME",
            width: 1440,
            height: 600,
            layoutMode: "VERTICAL",
            itemSpacing: 24,
            paddingTop: 32,
            paddingLeft: 16,
            fills: [{ type: "SOLID", color: { r: 0.2, g: 0.4, b: 0.8, a: 1 } }],
            children: [
              {
                id: "1:3",
                name: "Title",
                type: "TEXT",
                characters: "Welcome",
                style: { fontFamily: "Inter", fontSize: 48, fontWeight: 700 },
              },
            ],
          },
        ],
      },
    });

    const adapter = new ProviderToolAdapter(client);
    const page = await adapter.getCurrentPage({ maxDepth: 2, maxNodes: 100 });

    expect(page.id).toBe("0:1");
    expect(page.name).toBe("Landing");
    expect(page.rootNodes).toHaveLength(1);

    const hero = page.rootNodes[0]!;
    expect(hero.type).toBe("FRAME");
    expect(hero.geometry?.width).toBe(1440);
    expect(hero.layout?.layoutMode).toBe("VERTICAL");
    expect(hero.layout?.itemSpacing).toBe(24);
    expect(hero.layout?.padding?.top).toBe(32);
    expect(hero.fills?.[0]?.color?.hex).toBe("#3366CC");

    const title = hero.children[0]!;
    expect(title.parentId).toBe("1:2");
    expect(title.characters).toBe("Welcome");
    expect(title.typography?.fontFamily).toBe("Inter");
    expect(title.typography?.fontSize).toBe(48);
  });

  test("normalizes get_selection and get_design_context", async () => {
    const client = new StubMcpClient({
      get_selection: {
        nodes: [{ id: "10:1", name: "Button", type: "INSTANCE", componentId: "comp-1" }],
      },
      get_design_context: {
        node: { id: "10:1", name: "Button", type: "INSTANCE" },
        variables: [{ name: "color.primary", value: "#2563EB", type: "COLOR" }],
        styles: [{ id: "s1", name: "Heading/H1", type: "TEXT" }],
        components: [{ id: "comp-1", name: "PrimaryButton" }],
      },
    });

    const adapter = new ProviderToolAdapter(client);
    const sel = await adapter.getSelection();
    expect(sel.nodeIds).toEqual(["10:1"]);
    expect(sel.nodes[0]?.componentId).toBe("comp-1");

    const ctx = await adapter.getDesignContext("10:1", "react");
    expect(ctx.nodesById["10:1"]?.name).toBe("Button");
    expect(ctx.variables[0]?.name).toBe("color.primary");
    expect(ctx.components[0]?.name).toBe("PrimaryButton");
  });
});
