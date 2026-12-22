import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { ServerLaunchSpec } from "../provider/diagnostics";
import { CapabilityError, ConnectionError, ProviderToolError } from "../provider/errors";

export interface McpToolInfo {
  name: string;
  description?: string;
}

export interface McpToolCallResult {
  content: Array<{ type: string; text?: string; [key: string]: unknown }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface McpClientLike {
  connect(launch: ServerLaunchSpec, timeoutMs?: number): Promise<void>;
  disconnect(): Promise<void>;
  listTools(): Promise<McpToolInfo[]>;
  callTool(
    name: string,
    args?: Record<string, unknown>,
    timeoutMs?: number,
  ): Promise<McpToolCallResult>;
  isConnected(): boolean;
  getStderrTail(): string;
  onClose(listener: (reason?: string) => void): () => void;
}

const DEFAULT_CONNECT_TIMEOUT_MS = 10_000;
const DEFAULT_CALL_TIMEOUT_MS = 15_000;
const MAX_STDERR_CHARS = 4_000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Thin wrapper around the MCP SDK stdio Client.
 * Manages child-process spawning via StdioClientTransport, stderr capture,
 * timeouts, and clean shutdown.
 */
export class McpClient implements McpClientLike {
  private client: Client | undefined;
  private transport: StdioClientTransport | undefined;
  private connected = false;
  private stderrBuffer = "";
  private closeListeners = new Set<(reason?: string) => void>();

  public isConnected(): boolean {
    return this.connected;
  }

  public getStderrTail(): string {
    return this.stderrBuffer.trim();
  }

  public onClose(listener: (reason?: string) => void): () => void {
    this.closeListeners.add(listener);
    return () => {
      this.closeListeners.delete(listener);
    };
  }

  public async connect(
    launch: ServerLaunchSpec,
    timeoutMs = DEFAULT_CONNECT_TIMEOUT_MS,
  ): Promise<void> {
    if (this.connected) {
      await this.disconnect();
    }

    this.stderrBuffer = "";
    const transport = new StdioClientTransport({
      command: launch.command,
      args: launch.args,
      cwd: launch.cwd,
      stderr: "pipe",
    });

    if (transport.stderr) {
      transport.stderr.on("data", (chunk: Buffer | string) => {
        const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
        this.stderrBuffer += text;
        if (this.stderrBuffer.length > MAX_STDERR_CHARS) {
          this.stderrBuffer = this.stderrBuffer.slice(-MAX_STDERR_CHARS);
        }
      });
    }

    const client = new Client(
      { name: "figcraft-for-vscode", version: "0.1.0" },
      { capabilities: {} },
    );

    let lastTransportError: string | undefined;
    transport.onerror = (err: Error) => {
      lastTransportError = err.message;
    };

    transport.onclose = () => {
      const wasConnected = this.connected;
      this.connected = false;
      this.client = undefined;
      this.transport = undefined;
      if (wasConnected) {
        const detail = lastTransportError ?? this.getStderrTail();
        for (const listener of this.closeListeners) {
          listener(detail || "MCP server process closed unexpectedly");
        }
      }
    };

    this.transport = transport;
    this.client = client;

    try {
      await withTimeout(client.connect(transport), timeoutMs, "MCP initialization");
      this.connected = true;
    } catch (err) {
      await this.safeClose(client, transport);
      const stderr = this.getStderrTail();
      const baseMsg = err instanceof Error ? err.message : String(err);
      const suffix = stderr ? ` (stderr: ${stderr})` : "";
      throw new ConnectionError(`Failed to start or initialize FigCraft MCP server: ${baseMsg}${suffix}`, {
        cause: err,
      });
    }
  }

  public async disconnect(): Promise<void> {
    const client = this.client;
    const transport = this.transport;
    this.connected = false;
    this.client = undefined;
    this.transport = undefined;
    await this.safeClose(client, transport);
  }

  public async listTools(): Promise<McpToolInfo[]> {
    const client = this.requireClient();
    try {
      const res = await client.listTools();
      return (res.tools ?? []).map((t) => ({
        name: t.name,
        description: t.description,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ConnectionError(`Failed to list MCP tools: ${msg}`, { cause: err });
    }
  }

  public async callTool(
    name: string,
    args: Record<string, unknown> = {},
    timeoutMs = DEFAULT_CALL_TIMEOUT_MS,
  ): Promise<McpToolCallResult> {
    const client = this.requireClient();
    try {
      const result = await withTimeout(
        client.callTool({ name, arguments: args }),
        timeoutMs,
        `MCP tool "${name}"`,
      );
      const typed = result as McpToolCallResult;
      if (typed.isError) {
        const text = typed.content?.find((c) => typeof c.text === "string")?.text;
        throw new ProviderToolError(name, text ?? `Tool "${name}" returned an error.`);
      }
      return typed;
    } catch (err) {
      if (err instanceof ProviderToolError || err instanceof CapabilityError) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      if (/unknown tool|tool .* not found/i.test(msg)) {
        throw new CapabilityError(name, msg);
      }
      throw new ProviderToolError(name, msg, { cause: err });
    }
  }

  private requireClient(): Client {
    if (!this.connected || !this.client) {
      throw new ConnectionError("Not connected to FigCraft MCP server.");
    }
    return this.client;
  }

  private async safeClose(
    client: Client | undefined,
    transport: StdioClientTransport | undefined,
  ): Promise<void> {
    try {
      if (client) {
        await client.close();
      } else if (transport) {
        await transport.close();
      }
    } catch {
      // Ignore cleanup errors during disconnect/teardown.
    }
  }
}
