import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { ProviderToolAdapter } from "../src/adapter/ProviderToolAdapter";
import type { McpClientLike, McpToolCallResult, McpToolInfo } from "../src/mcp/McpClient";
import { resolveServerLaunch } from "../src/provider/diagnostics";
import { ProviderProcessManager } from "../src/provider/ProviderProcessManager";

describe("storytold/figcraft 0.21.0 MCP integration", () => {
  test("resolveServerLaunch supports figcraft-cli binary and storytold repo directory", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "figcraft-cli-test-"));
    try {
      const cliBin = path.join(dir, "target", "release", "figcraft-cli");
      fs.mkdirSync(path.dirname(cliBin), { recursive: true });
      fs.writeFileSync(cliBin, "", "utf8");

      const fromRepo = resolveServerLaunch(dir, {
        workspaceRoot: dir,
        mcpMode: "when-closed-headless",
      });
      expect(fromRepo.mode).toBe("figcraft-cli");
      expect(fromRepo.command).toBe(cliBin);
      expect(fromRepo.args).toContain("--when-closed");
      expect(fromRepo.args).toContain("headless");
      expect(fromRepo.args).toContain("--automation-read-root");

      const fromBin = resolveServerLaunch(cliBin, {
        workspaceRoot: dir,
        mcpMode: "headless",
      });
      expect(fromBin.mode).toBe("figcraft-cli");
      expect(fromBin.command).toBe(cliBin);
      expect(fromBin.args).toContain("--headless");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("ProviderProcessManager marks storytold/figcraft tools as standalone ready", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "figcraft-cli-pm-"));
    try {
      const cliBin = path.join(dir, "figcraft-cli");
      fs.writeFileSync(cliBin, "", "utf8");

      const fakeClient: McpClientLike = {
        connect: async () => {},
        disconnect: async () => {},
        listTools: async (): Promise<McpToolInfo[]> => [
          { name: "inspect_document" },
          { name: "design_context" },
          { name: "get_node" },
          { name: "export" },
          { name: "open_file" },
        ],
        callTool: async () => ({ content: [{ type: "text", text: "{}" }] }),
        isConnected: () => true,
        getStderrTail: () => "",
        onClose: () => () => {},
      };

      const pm = new ProviderProcessManager({ createClient: () => fakeClient });
      const health = await pm.connect(cliBin, { workspaceRoot: dir });
      expect(health.status.state).toBe("connected");
      expect(health.status.message).toContain("standalone ready");
      expect(health.figmaPluginConnected).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("ProviderToolAdapter normalizes storytold/figcraft design_context and export", async () => {
    const calls: Array<{ name: string; args?: Record<string, unknown> }> = [];
    const fakeClient: McpClientLike = {
      connect: async () => {},
      disconnect: async () => {},
      listTools: async () => [],
      callTool: async (name, args): Promise<McpToolCallResult> => {
        calls.push({ name, args });
        if (name === "design_context") {
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  version: 1,
                  document: { name: "Demo.figcraft", page: { id: "0:1", name: "Main" } },
                  nodes: [
                    {
                      id: "1:1",
                      name: "Login Card",
                      type: "FRAME",
                      explicit: {
                        layoutMode: "VERTICAL",
                        itemSpacing: 12,
                        cornerRadius: 8,
                        fills: [{ type: "SOLID", color: { r: 1, g: 1, b: 1, a: 1 } }],
                      },
                      derived: {
                        absoluteBounds: { x: 0, y: 0, width: 360, height: 240 },
                      },
                      tokens: { fill: { name: "surface-primary" } },
                      unsupported: [{ property: "blendMode", why: "not mapped" }],
                      children: [],
                    },
                  ],
                  variables: {
                    "var:1": { name: "surface-primary", collection: "Theme", type: "COLOR", resolved: "#FFFFFF" },
                  },
                }),
              },
            ],
          };
        }
        if (name === "export") {
          return {
            content: [{ type: "image", data: "ZmFrZV9wbmc=", mimeType: "image/png" }],
          };
        }
        return { content: [{ type: "text", text: "{}" }] };
      },
      isConnected: () => true,
      getStderrTail: () => "",
      onClose: () => () => {},
    };

    const adapter = new ProviderToolAdapter(fakeClient, ["design_context", "get_node", "export", "open_file"]);
    const page = await adapter.getCurrentPage({ maxDepth: 2 });
    expect(page.name).toBe("Main");
    expect(page.rootNodes[0]?.geometry?.width).toBe(360);
    expect(page.rootNodes[0]?.layout?.itemSpacing).toBe(12);
    expect(page.rootNodes[0]?.unsupportedProperties?.[0]).toContain("blendMode");

    const tokens = await adapter.listTokens();
    expect(tokens[0]?.name).toBe("surface-primary");
    expect(tokens[0]?.value).toBe("#FFFFFF");

    const img = await adapter.exportImage("1:1", "PNG", 2);
    expect(img.base64).toBe("ZmFrZV9wbmc=");
    expect(calls.some((c) => c.name === "export" && c.args?.format === "png")).toBe(true);
  });

  test("ProviderToolAdapter handles devStatus and comment.list / add / reply / resolve", async () => {
    const calls: Array<{ name: string; args?: Record<string, unknown> }> = [];
    const fakeClient: McpClientLike = {
      connect: async () => {},
      disconnect: async () => {},
      listTools: async () => [],
      callTool: async (name, args): Promise<McpToolCallResult> => {
        calls.push({ name, args });
        if (name === "run_command" && args?.command === "comment.list") {
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  comments: [
                    {
                      id: 9001,
                      text: "Check button padding",
                      author: "Designer",
                      frameName: "01.2 Welcome",
                      resolved: false,
                      replies: [{ author: "Dev", text: "Updated to 16px" }],
                    },
                  ],
                }),
              },
            ],
          };
        }
        return { content: [{ type: "text", text: "{}" }] };
      },
      isConnected: () => true,
      getStderrTail: () => "",
      onClose: () => () => {},
    };

    const adapter = new ProviderToolAdapter(fakeClient, ["design_context", "run_command"]);
    const comments = await adapter.listComments("open");
    expect(comments).toHaveLength(1);
    expect(comments[0]?.id).toBe("9001");
    expect(comments[0]?.replies[0]?.text).toBe("Updated to 16px");

    await adapter.addComment({ id: "5350", name: "Welcome", type: "FRAME", children: [], childIds: [] }, "Looks good");
    await adapter.replyComment("9001", "Done");
    await adapter.resolveComment("9001", true);

    expect(calls.some((c) => c.args?.command === "comment.add")).toBe(true);
    expect(calls.some((c) => c.args?.command === "comment.reply")).toBe(true);
    expect(calls.some((c) => c.args?.command === "comment.resolve")).toBe(true);
  });
});
