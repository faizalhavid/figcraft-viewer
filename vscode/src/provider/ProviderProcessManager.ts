import type { ConnectionState, ProviderStatus } from "../figcraftState";
import { McpClient, type McpClientLike, type McpToolInfo } from "../mcp/McpClient";
import {
  resolveServerLaunch,
  type DiagnosticsOptions,
  type FigcraftMcpMode,
  type ServerLaunchSpec,
} from "./diagnostics";
import { PrerequisiteError } from "./errors";

export interface ProviderHealth {
  status: ProviderStatus;
  tools: McpToolInfo[];
  figmaPluginConnected: boolean;
  launch?: ServerLaunchSpec;
}

export interface ProviderProcessManagerOptions {
  createClient?: () => McpClientLike;
  diagnosticsOptions?: DiagnosticsOptions;
  connectTimeoutMs?: number;
}

/**
 * Manages the FigCraft MCP child process lifecycle, connection state machine,
 * and health diagnostics (missing prerequisites vs server error vs plugin status).
 */
export class ProviderProcessManager {
  private readonly createClient: () => McpClientLike;
  private readonly diagnosticsOptions?: DiagnosticsOptions;
  private readonly connectTimeoutMs?: number;

  private client: McpClientLike | undefined;
  private unsubscribeClose: (() => void) | undefined;
  private status: ProviderStatus = {
    state: "disconnected",
    message: "Figcraft MCP server not connected",
  };
  private tools: McpToolInfo[] = [];
  private figmaPluginConnected = false;
  private stateListeners = new Set<(health: ProviderHealth) => void>();

  constructor(options?: ProviderProcessManagerOptions) {
    this.createClient = options?.createClient ?? (() => new McpClient());
    this.diagnosticsOptions = options?.diagnosticsOptions;
    this.connectTimeoutMs = options?.connectTimeoutMs;
  }

  public getHealth(): ProviderHealth {
    return {
      status: this.status,
      tools: this.tools,
      figmaPluginConnected: this.figmaPluginConnected,
    };
  }

  public getClient(): McpClientLike | undefined {
    return this.client?.isConnected() ? this.client : undefined;
  }

  public onHealthChange(listener: (health: ProviderHealth) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public async connect(
    serverPath: string | undefined,
    connectOptions?: {
      workspaceRoot?: string;
      extraReadRoots?: string[];
      mcpMode?: FigcraftMcpMode;
    },
  ): Promise<ProviderHealth> {
    await this.disconnectInternal(false);

    this.setState("starting", "Checking FigCraft prerequisites...");
    let launch: ServerLaunchSpec;
    try {
      launch = resolveServerLaunch(serverPath, {
        ...this.diagnosticsOptions,
        workspaceRoot: connectOptions?.workspaceRoot ?? this.diagnosticsOptions?.workspaceRoot,
        extraReadRoots: connectOptions?.extraReadRoots ?? this.diagnosticsOptions?.extraReadRoots,
        mcpMode: connectOptions?.mcpMode ?? this.diagnosticsOptions?.mcpMode,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const state: ConnectionState = err instanceof PrerequisiteError ? "disconnected" : "error";
      this.tools = [];
      this.figmaPluginConnected = false;
      this.setState(state, msg);
      return this.getHealth();
    }

    this.setState("connecting", `Starting FigCraft MCP server (${launch.mode})...`);
    const client = this.createClient();
    this.client = client;
    this.unsubscribeClose = client.onClose((reason) => {
      this.tools = [];
      this.figmaPluginConnected = false;
      this.client = undefined;
      this.setState("error", `FigCraft MCP server exited unexpectedly: ${reason ?? "unknown reason"}`);
    });

    try {
      await client.connect(launch, this.connectTimeoutMs);
      const tools = await client.listTools();
      this.tools = tools;

      const isStorytold = tools.some(
        (t) => t.name === "design_context" || t.name === "inspect_document",
      );
      const pluginConnected = isStorytold ? true : await this.probePluginStatus(client, tools);
      this.figmaPluginConnected = pluginConnected;

      const summary = isStorytold
        ? `Connected to FigCraft MCP (${tools.length} tools, standalone ready)`
        : pluginConnected
          ? `Connected to FigCraft MCP (${tools.length} tools, Figma plugin active)`
          : `Connected to FigCraft MCP (${tools.length} tools; Figma Desktop plugin not detected)`;

      this.setState("connected", summary);
      return {
        ...this.getHealth(),
        launch,
      };
    } catch (err) {
      await this.disconnectInternal(false);
      const msg = err instanceof Error ? err.message : String(err);
      this.tools = [];
      this.figmaPluginConnected = false;
      this.setState("error", msg);
      return this.getHealth();
    }
  }

  public async reconnect(
    serverPath: string | undefined,
    connectOptions?: {
      workspaceRoot?: string;
      extraReadRoots?: string[];
      mcpMode?: FigcraftMcpMode;
    },
  ): Promise<ProviderHealth> {
    await this.disconnect();
    return this.connect(serverPath, connectOptions);
  }

  public async disconnect(): Promise<void> {
    await this.disconnectInternal(true);
  }

  private async disconnectInternal(emitDisconnected: boolean): Promise<void> {
    if (this.unsubscribeClose) {
      this.unsubscribeClose();
      this.unsubscribeClose = undefined;
    }
    const client = this.client;
    this.client = undefined;
    if (client) {
      await client.disconnect();
    }
    this.tools = [];
    this.figmaPluginConnected = false;
    if (emitDisconnected) {
      this.setState("disconnected", "Figcraft MCP server disconnected");
    }
  }

  private async probePluginStatus(client: McpClientLike, tools: McpToolInfo[]): Promise<boolean> {
    const hasPing = tools.some((t) => t.name === "ping");
    if (hasPing) {
      try {
        await client.callTool("ping", {}, 3_000);
      } catch {
        // Non-fatal: server is up even if ping fails.
      }
    }

    const hasChannel = tools.some((t) => t.name === "get_channel");
    if (hasChannel) {
      try {
        const res = await client.callTool("get_channel", {}, 3_000);
        const text = res.content?.find((c) => typeof c.text === "string")?.text ?? "";
        if (text && !/not connected|no channel|none/i.test(text)) {
          return true;
        }
      } catch {
        return false;
      }
    }

    return false;
  }

  private setState(state: ConnectionState, message: string): void {
    this.status = { state, message };
    const health = this.getHealth();
    for (const listener of this.stateListeners) {
      listener(health);
    }
  }
}
