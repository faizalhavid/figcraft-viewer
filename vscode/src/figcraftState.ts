/**
 * Figcraft extension state.
 *
 * NOTE: this module intentionally has no `vscode` imports so that simple
 * state logic stays independent of VS Code APIs (working principle: domain
 * logic independent of VS Code APIs).
 */

import type { DesignComment, DesignNode, DesignPage, DesignSystemSummary } from "./domain/design/models";
import type {
  AiComponentRecommendation,
  AiSlicingRecommendation,
} from "./domain/slicing/aiSlicing";
import type { SlicingBreakdown } from "./domain/slicing/slicingEngine";
import type { WorkspaceProfile } from "./workspace/awareness";

export type ConnectionState = "disconnected" | "starting" | "connecting" | "connected" | "error";
export type AiRecommendationDecision = "accepted" | "dismissed";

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
  pages: DesignPage[];
  currentPage?: DesignPage;
  selectedNode?: DesignNode;
  nodesById: Record<string, DesignNode>;
  readyForDevOnly: boolean;
  comments: DesignComment[];
  designSystem?: DesignSystemSummary;
  workspaceProfile?: WorkspaceProfile;
  selection: string[];
  assetExports: AssetExport[];
  slicingAvailable: boolean;
  slicingBreakdown?: SlicingBreakdown;
  aiRecommendations?: AiSlicingRecommendation;
  aiRecommendationDecisions: Record<string, AiRecommendationDecision>;
  completedChecklistIds: Record<string, boolean>;

  constructor() {
    this.connection = {
      state: "disconnected",
      message: "Figcraft MCP server not configured (set figcraft.serverPath)",
    };
    this.providerTools = [];
    this.figmaPluginConnected = false;
    this.designContextAvailable = false;
    this.pages = [];
    this.nodesById = {};
    this.readyForDevOnly = false;
    this.comments = [];
    this.selection = [];
    this.assetExports = [];
    this.slicingAvailable = false;
    this.aiRecommendationDecisions = {};
    this.completedChecklistIds = {};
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

  setPages(pages: DesignPage[]): void {
    this.pages = pages;
    this.currentPage = pages[0];
    this.designContextAvailable = pages.length > 0;
    const index: Record<string, DesignNode> = {};
    const walk = (nodes: DesignNode[]): void => {
      for (const n of nodes) {
        index[n.id] = n;
        if (n.children.length > 0) {
          walk(n.children);
        }
      }
    };
    for (const p of pages) {
      walk(p.rootNodes);
    }
    this.nodesById = index;
  }

  setCurrentPage(page: DesignPage | undefined): void {
    this.setPages(page ? [page] : []);
  }

  setSelectedNode(node: DesignNode | undefined): void {
    this.selectedNode = node;
    if (node) {
      this.nodesById[node.id] = node;
      this.selection = [node.id];
    } else {
      this.selection = [];
    }
  }

  toggleReadyForDevFilter(): boolean {
    this.readyForDevOnly = !this.readyForDevOnly;
    return this.readyForDevOnly;
  }

  setComments(comments: DesignComment[]): void {
    this.comments = comments;
  }

  setDesignSystem(ds: DesignSystemSummary | undefined): void {
    this.designSystem = ds;
  }

  setWorkspaceProfile(profile: WorkspaceProfile | undefined): void {
    this.workspaceProfile = profile;
  }

  addAssetExport(asset: AssetExport): void {
    this.assetExports = [...this.assetExports, asset];
  }

  setSlicingAvailable(available: boolean): void {
    this.slicingAvailable = available;
  }

  setSlicingBreakdown(breakdown: SlicingBreakdown | undefined): void {
    this.slicingBreakdown = breakdown;
    this.slicingAvailable = Boolean(breakdown);
    this.completedChecklistIds = {};
    if (!breakdown) {
      this.aiRecommendations = undefined;
      this.aiRecommendationDecisions = {};
    }
  }

  toggleChecklistItem(id: string): void {
    this.completedChecklistIds = {
      ...this.completedChecklistIds,
      [id]: !this.completedChecklistIds[id],
    };
  }

  setAiRecommendations(recommendations: AiSlicingRecommendation | undefined): void {
    this.aiRecommendations = recommendations;
    this.aiRecommendationDecisions = {};
  }

  setAiRecommendationDecision(nodeId: string, decision: AiRecommendationDecision): void {
    this.aiRecommendationDecisions = {
      ...this.aiRecommendationDecisions,
      [nodeId]: decision,
    };
  }

  getAcceptedAiRecommendations(): AiComponentRecommendation[] {
    if (!this.aiRecommendations) {
      return [];
    }
    return this.aiRecommendations.componentRecommendations.filter(
      (rec) => this.aiRecommendationDecisions[rec.nodeId] === "accepted",
    );
  }
}
