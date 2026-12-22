/**
 * Figcraft extension state.
 *
 * NOTE: this module intentionally has no `vscode` imports so that simple
 * state logic stays independent of VS Code APIs (working principle: domain
 * logic independent of VS Code APIs).
 */

export type ConnectionState = "disconnected" | "starting" | "connecting" | "connected" | "error";

export interface ProviderStatus {
  state: ConnectionState;
  message: string;
}

export interface AssetExport {
  id: string;
  name: string;
  format: string;
  path?: string;
}

export class FigcraftState {
  connection: ProviderStatus;
  providerTools: string[];
  figmaPluginConnected: boolean;
  designContextAvailable: boolean;
  selection: string[];
  assetExports: AssetExport[];
  slicingAvailable: boolean;

  constructor() {
    this.connection = {
      state: "disconnected",
      message: "Figcraft MCP server not configured (set figcraft.serverPath)",
    };
    this.providerTools = [];
    this.figmaPluginConnected = false;
    this.designContextAvailable = false;
    this.selection = [];
    this.assetExports = [];
    this.slicingAvailable = false;
  }

  /**
   * Updates connection status from ProviderProcessManager health events.
   */
  setProviderHealth(
    status: ProviderStatus,
    tools: string[] = [],
    figmaPluginConnected = false,
  ): void {
    this.connection = status;
    this.providerTools = tools;
    this.figmaPluginConnected = figmaPluginConnected;
  }

  /**
   * Re-evaluate the connection status from the configured server path.
   */
  refreshConnection(serverPath: string | undefined): void {
    if (!serverPath) {
      this.connection = {
        state: "disconnected",
        message: "Figcraft MCP server not configured (set figcraft.serverPath)",
      };
      this.providerTools = [];
      this.figmaPluginConnected = false;
    } else {
      this.connection = {
        state: "disconnected",
        message: `Figcraft MCP server configured at ${serverPath} (run Check Provider Connection to connect)`,
      };
    }
  }

  setDesignContextAvailable(available: boolean): void {
    this.designContextAvailable = available;
  }

  setSelection(ids: string[]): void {
    this.selection = ids;
  }

  addAssetExport(asset: AssetExport): void {
    this.assetExports = [...this.assetExports, asset];
  }

  setSlicingAvailable(available: boolean): void {
    this.slicingAvailable = available;
  }
}
