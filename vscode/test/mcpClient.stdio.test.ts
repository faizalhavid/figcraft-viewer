import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { McpClient } from "../src/mcp/McpClient";
import { ProviderToolError } from "../src/provider/errors";

const tempDirs: string[] = [];

function createFakeMcpServerFile(): { dir: string; file: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "figcraft-mcp-"));
  tempDirs.push(dir);
  const file = path.join(dir, "fake-server.mjs");

  const serverSource = `
import { McpServer } from "${path.resolve("node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.js")}";
import { StdioServerTransport } from "${path.resolve("node_modules/@modelcontextprotocol/sdk/dist/esm/server/stdio.js")}";

const server = new McpServer({ name: "FakeFigCraft", version: "0.0.1" });

server.tool("ping", "Health check", {}, async () => ({
  content: [{ type: "text", text: "pong" }],
}));

server.tool("fail_tool", "Always fails", {}, async () => ({
  isError: true,
  content: [{ type: "text", text: "Simulated tool failure" }],
}));

const transport = new StdioServerTransport();
await server.connect(transport);
`;
  fs.writeFileSync(file, serverSource);
  return { dir, file };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("McpClient (stdio integration with fake MCP server)", () => {
  test("connects, lists tools, calls tool, maps tool error, and disconnects cleanly", async () => {
    const { dir, file } = createFakeMcpServerFile();
    const client = new McpClient();

    await client.connect({
      command: process.execPath,
      args: [file],
      cwd: dir,
      mode: "built",
      entrypoint: file,
    });

    expect(client.isConnected()).toBe(true);

    const tools = await client.listTools();
    expect(tools.map((t) => t.name)).toContain("ping");
    expect(tools.map((t) => t.name)).toContain("fail_tool");

    const pingResult = await client.callTool("ping");
    expect(pingResult.content[0]?.text).toBe("pong");

    await expect(client.callTool("fail_tool")).rejects.toThrow(ProviderToolError);

    await client.disconnect();
    expect(client.isConnected()).toBe(false);
  });
});
