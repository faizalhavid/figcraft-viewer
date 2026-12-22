import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { McpClientLike, McpToolCallResult, McpToolInfo } from "../src/mcp/McpClient";
import type { ServerLaunchSpec } from "../src/provider/diagnostics";
import { ProviderProcessManager } from "../src/provider/ProviderProcessManager";

const tempDirs: string[] = [];

function makeBuiltServerDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "figcraft-mgr-"));
  tempDirs.push(dir);
  const entry = path.join(dir, "dist", "mcp-server", "index.js");
  fs.mkdirSync(path.dirname(entry), { recursive: true });
  fs.writeFileSync(entry, "// stub");
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

class FakeMcpClient implements McpClientLike {
  public connected = false;
  public disconnectCalls = 0;
  private closeListeners = new Set<(reason?: string) => void>();

  constructor(
    private readonly behavior: {
      tools?: McpToolInfo[];
      channelText?: string;
      failConnect?: Error;
    } = {},
  ) {}

  async connect(_launch: ServerLaunchSpec): Promise<void> {
    if (this.behavior.failConnect) {
      throw this.behavior.failConnect;
    }
    this.connected = true;
  }

  async disconnect(): Promise<void> {
    this.disconnectCalls += 1;
    this.connected = false;
  }

  async listTools(): Promise<McpToolInfo[]> {
    return this.behavior.tools ?? [{ name: "ping" }, { name: "get_channel" }];
  }

  async callTool(name: string): Promise<McpToolCallResult> {
    if (name === "get_channel") {
      return {
        content: [{ type: "text", text: this.behavior.channelText ?? "channel-abc" }],
      };
    }
    return { content: [{ type: "text", text: "pong" }] };
  }

  isConnected(): boolean {
    return this.connected;
  }

  getStderrTail(): string {
    return "";
  }

  onClose(listener: (reason?: string) => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  simulateUnexpectedExit(reason: string): void {
    this.connected = false;
    for (const l of this.closeListeners) {
      l(reason);
    }
  }
}

describe("ProviderProcessManager", () => {
  test("transitions through starting -> connecting -> connected and detects active plugin", async () => {
    const dir = makeBuiltServerDir();
    const fake = new FakeMcpClient({ channelText: "doc-123" });
    const manager = new ProviderProcessManager({
      createClient: () => fake,
      diagnosticsOptions: { nodeVersion: "22.0.0" },
    });

    const states: string[] = [];
    manager.onHealthChange((h) => states.push(h.status.state));

    const health = await manager.connect(dir);
    expect(states).toEqual(["starting", "connecting", "connected"]);
    expect(health.status.state).toBe("connected");
    expect(health.figmaPluginConnected).toBe(true);
    expect(health.tools.map((t) => t.name)).toEqual(["ping", "get_channel"]);

    await manager.disconnect();
    expect(fake.disconnectCalls).toBe(1);
    expect(manager.getHealth().status.state).toBe("disconnected");
  });

  test("distinguishes missing plugin channel while server is connected", async () => {
    const dir = makeBuiltServerDir();
    const fake = new FakeMcpClient({ channelText: "No channel joined" });
    const manager = new ProviderProcessManager({
      createClient: () => fake,
      diagnosticsOptions: { nodeVersion: "22.0.0" },
    });

    const health = await manager.connect(dir);
    expect(health.status.state).toBe("connected");
    expect(health.figmaPluginConnected).toBe(false);
    expect(health.status.message).toContain("Figma Desktop plugin not detected");
  });

  test("handles unexpected server exit", async () => {
    const dir = makeBuiltServerDir();
    const fake = new FakeMcpClient();
    const manager = new ProviderProcessManager({
      createClient: () => fake,
      diagnosticsOptions: { nodeVersion: "22.0.0" },
    });

    await manager.connect(dir);
    fake.simulateUnexpectedExit("SIGKILL");

    const health = manager.getHealth();
    expect(health.status.state).toBe("error");
    expect(health.status.message).toContain("SIGKILL");
  });

  test("returns disconnected with prerequisite message when serverPath is missing", async () => {
    const manager = new ProviderProcessManager({
      diagnosticsOptions: { nodeVersion: "22.0.0" },
    });

    const health = await manager.connect(undefined);
    expect(health.status.state).toBe("disconnected");
    expect(health.status.message).toContain("figcraft.serverPath");
  });
});
