import * as path from "node:path";
import * as vscode from "vscode";
import type { ProviderToolAdapter } from "../adapter/ProviderToolAdapter";
import {
  resolveWorkspaceDestination,
  writeExportedAsset,
  type AssetFormat,
} from "../domain/asset/exporter";
import type { DesignNode } from "../domain/design/models";
import { buildAiPromptPack } from "../domain/slicing/aiPromptPack";
import { runDeterministicSlicing } from "../domain/slicing/slicingEngine";
import { matchNodeToTokens, parseWorkspaceTokens } from "../domain/suggestion/tokenMatcher";
import type { FigcraftState } from "../figcraftState";
import { scanWorkspaceComponents } from "../workspace/componentScanner";

export interface LmToolsDeps {
  state: FigcraftState;
  getAdapter: () => ProviderToolAdapter | undefined;
  getWorkspaceRoot: () => string | undefined;
}

type LmRegisterToolFn = (
  name: string,
  tool: {
    invoke: (
      options: { input?: Record<string, unknown> },
      token: vscode.CancellationToken,
    ) => Promise<unknown>;
  },
) => vscode.Disposable;

function makeTextToolResult(text: string): unknown {
  const lmNs = vscode as unknown as Record<string, unknown>;
  const ResultCtor = lmNs.LanguageModelToolResult as
    | (new (content: unknown[]) => unknown)
    | undefined;
  const TextPartCtor = lmNs.LanguageModelTextPart as
    | (new (value: string) => unknown)
    | undefined;

  if (ResultCtor && TextPartCtor) {
    return new ResultCtor([new TextPartCtor(text)]);
  }
  return { content: [{ value: text }] };
}

/**
 * Registers native VS Code Language Model Tools (if supported by the host VS Code)
 * so Copilot / VS Code Chat agents can query Figcraft directly.
 */
export function registerFigcraftLmTools(
  context: vscode.ExtensionContext,
  deps: LmToolsDeps,
): boolean {
  const lm = (vscode as unknown as { lm?: Record<string, unknown> }).lm;
  const registerTool = lm?.registerTool as LmRegisterToolFn | undefined;
  if (typeof registerTool !== "function") {
    return false;
  }

  const getDesignBrief = registerTool.call(lm, "figcraft_get_design_brief", {
    invoke: async (options) => {
      const nodeId = typeof options.input?.nodeId === "string" ? options.input.nodeId : undefined;
      let node: DesignNode | undefined = nodeId
        ? deps.state.nodesById[nodeId]
        : deps.state.selectedNode;

      const adapter = deps.getAdapter();
      if (!node && nodeId && adapter) {
        node = await adapter.getNode(nodeId, { maxDepth: 10 });
      } else if (node && adapter) {
        try {
          node = await adapter.getNode(node.id, { maxDepth: 10 });
        } catch {
          // Keep cached node if deep fetch fails
        }
      }

      if (!node) {
        return makeTextToolResult("No design node is currently selected or loaded in Figcraft.");
      }

      const profile = deps.state.workspaceProfile;
      const existingComponents =
        profile && profile.componentDirs.length > 0
          ? scanWorkspaceComponents(profile.rootDir, profile.componentDirs)
          : [];
      const tokenMatches =
        profile && profile.tokenFiles.length > 0
          ? matchNodeToTokens(node, parseWorkspaceTokens(profile.rootDir, profile.tokenFiles))
          : [];
      const pack = buildAiPromptPack({
        node,
        breakdown: runDeterministicSlicing(node),
        workspaceProfile: profile,
        existingComponents,
        tokenMatches,
        exportedAssets: deps.state.assetExports,
        acceptedAiNotes: deps.state.getAcceptedAiRecommendations(),
      });
      return makeTextToolResult(pack);
    },
  });

  const exportAsset = registerTool.call(lm, "figcraft_export_asset", {
    invoke: async (options) => {
      const adapter = deps.getAdapter();
      const wsRoot = deps.getWorkspaceRoot();
      if (!adapter || !wsRoot) {
        return makeTextToolResult("Figcraft MCP is not connected or no workspace folder is open.");
      }
      const nodeId =
        typeof options.input?.nodeId === "string"
          ? options.input.nodeId
          : deps.state.selectedNode?.id;
      if (!nodeId) {
        return makeTextToolResult("No nodeId provided and no node selected.");
      }
      const rawFmt = typeof options.input?.format === "string" ? options.input.format.toUpperCase() : "PNG";
      const format: AssetFormat =
        rawFmt === "SVG" || rawFmt === "JPG" || rawFmt === "PDF" ? rawFmt : "PNG";
      const destRel =
        typeof options.input?.destinationDir === "string"
          ? options.input.destinationDir
          : deps.state.workspaceProfile?.assetDirs[0] ?? "public/assets";

      const destDir = resolveWorkspaceDestination(wsRoot, destRel);
      const { base64 } = await adapter.exportImage(nodeId, format, 2);
      const outcome = await writeExportedAsset({
        workspaceRoot: wsRoot,
        destinationDir: destDir,
        nodeName: deps.state.nodesById[nodeId]?.name ?? `asset-${nodeId}`,
        format,
        base64,
        onConflict: async () => "rename",
      });
      if (outcome.status === "written" && outcome.filePath) {
        deps.state.addAssetExport({
          id: nodeId,
          name: path.basename(outcome.filePath),
          format,
          path: outcome.filePath,
        });
      }
      return makeTextToolResult(JSON.stringify(outcome));
    },
  });

  const compareDesign = registerTool.call(lm, "figcraft_compare_design", {
    invoke: async (options) => {
      const adapter = deps.getAdapter();
      if (!adapter) {
        return makeTextToolResult("Figcraft MCP is not connected.");
      }
      const nodeId =
        typeof options.input?.nodeId === "string"
          ? options.input.nodeId
          : deps.state.selectedNode?.id;
      const imagePath = typeof options.input?.imagePath === "string" ? options.input.imagePath : "";
      if (!nodeId || !imagePath) {
        return makeTextToolResult("Both nodeId and imagePath are required.");
      }
      const result = await adapter.compareDesign(nodeId, imagePath);
      return makeTextToolResult(JSON.stringify(result, null, 2));
    },
  });

  context.subscriptions.push(getDesignBrief, exportAsset, compareDesign);
  return true;
}
