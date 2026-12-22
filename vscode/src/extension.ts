import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { ProviderToolAdapter } from "./adapter/ProviderToolAdapter";
import { OpenAiCompatibleProvider } from "./ai/OpenAiCompatibleProvider";
import { VsCodeLmProvider } from "./ai/VsCodeLmProvider";
import { registerFigcraftLmTools } from "./ai/vsCodeLmTools";
import {
  resolveWorkspaceDestination,
  writeExportedAsset,
  type AssetFormat,
  type ConflictResolution,
} from "./domain/asset/exporter";
import type { DesignNode } from "./domain/design/models";
import { buildAiPromptPack } from "./domain/slicing/aiPromptPack";
import { enrichBreakdownWithAi, type AiSlicingProvider } from "./domain/slicing/aiSlicing";
import { serializeSlicingMarkdown } from "./domain/slicing/markdownSerializer";
import { runDeterministicSlicing } from "./domain/slicing/slicingEngine";
import { generateCssSuggestion } from "./domain/suggestion/cssMapper";
import { generateMobileSnippet, type MobileTarget } from "./domain/suggestion/mobileMapper";
import { generateFrameworkSnippet, toPascalCase } from "./domain/suggestion/reactMapper";
import { generateTailwindSuggestion } from "./domain/suggestion/tailwindMapper";
import { matchNodeToTokens, parseWorkspaceTokens } from "./domain/suggestion/tokenMatcher";
import { FigcraftState, type AssetExport } from "./figcraftState";
import { captureAdbScreenshot, listAdbDevices } from "./provider/adbCapture";
import { resolveServerLaunch, type FigcraftMcpMode } from "./provider/diagnostics";
import { convertToFigcraft, defaultFigcraftOutputPath } from "./provider/figConverter";
import { ProviderProcessManager } from "./provider/ProviderProcessManager";
import { getActiveWorkspaceProfile, getWorkspaceFolder } from "./workspace";
import { scanWorkspaceComponents } from "./workspace/componentScanner";
import { AssetManagerViewProvider } from "./views/AssetManagerView";
import { CommentsViewProvider } from "./views/CommentsView";
import { ConnectionViewProvider } from "./views/ConnectionView";
import { DesignBrowserViewProvider } from "./views/DesignBrowserView";
import { DesignSystemViewProvider } from "./views/DesignSystemView";
import { InspectorViewProvider, type InspectorProp } from "./views/InspectorView";
import { PreviewWebviewPanel } from "./views/PreviewWebviewPanel";
import { SlicingViewProvider } from "./views/SlicingView";

let activeProviderManager: ProviderProcessManager | undefined;

const AI_API_KEY_SECRET = "figcraft.ai.apiKey";

function getConfiguredServerPath(): string | undefined {
  return vscode.workspace.getConfiguration("figcraft").get<string>("serverPath");
}

const extraReadRoots = new Set<string>();

function getConnectOptions(): {
  workspaceRoot?: string;
  extraReadRoots: string[];
  mcpMode: FigcraftMcpMode;
} {
  const cfg = vscode.workspace.getConfiguration("figcraft");
  const mode = cfg.get<FigcraftMcpMode>("mcpMode") ?? "when-closed-headless";
  return {
    workspaceRoot: getWorkspaceFolder()?.uri.fsPath,
    extraReadRoots: Array.from(extraReadRoots),
    mcpMode: mode,
  };
}

async function resolveAiProvider(
  secrets: vscode.SecretStorage,
): Promise<AiSlicingProvider> {
  const cfg = vscode.workspace.getConfiguration("figcraft");
  const mode = cfg.get<string>("ai.provider") ?? "auto";
  const endpoint = (cfg.get<string>("ai.endpoint") ?? "").trim();
  const model = (cfg.get<string>("ai.model") ?? "gpt-4o-mini").trim();
  const apiKey = await secrets.get(AI_API_KEY_SECRET);

  if (mode === "custom-endpoint") {
    return new OpenAiCompatibleProvider({ endpoint, model, apiKey });
  }
  if (mode === "vscode-lm") {
    return new VsCodeLmProvider();
  }

  // auto: prefer custom endpoint if user explicitly configured one, otherwise vscode.lm
  if (endpoint) {
    return new OpenAiCompatibleProvider({ endpoint, model, apiKey });
  }
  return new VsCodeLmProvider();
}

function getAdapter(manager: ProviderProcessManager): ProviderToolAdapter | undefined {
  const client = manager.getClient();
  if (!client) {
    return undefined;
  }
  const tools = manager.getHealth().tools.map((t) => t.name);
  return new ProviderToolAdapter(client, tools);
}

function unwrapDesignNode(arg: unknown): DesignNode | undefined {
  if (!arg || typeof arg !== "object") {
    return undefined;
  }
  const rec = arg as Record<string, unknown>;
  if (rec.kind === "node" && rec.node && typeof rec.node === "object") {
    return rec.node as DesignNode;
  }
  if (typeof rec.id === "string" && typeof rec.type === "string") {
    return arg as DesignNode;
  }
  return undefined;
}

export function activate(context: vscode.ExtensionContext): void {
  try {
    const state = new FigcraftState();
    const providerManager = new ProviderProcessManager();
    activeProviderManager = providerManager;

    // Workspace detection & local awareness (read-only).
    const workspaceFolder = getWorkspaceFolder();
    if (!workspaceFolder) {
      vscode.window.showInformationMessage(
        "No workspace folder open. Open a folder to enable workspace features.",
      );
    } else {
      state.setWorkspaceProfile(getActiveWorkspaceProfile());
    }

    // Views
    const connectionProvider = new ConnectionViewProvider(state);
    const designProvider = new DesignBrowserViewProvider(state, async (nodeId) => {
      const adapter = getAdapter(providerManager);
      if (!adapter) {
        return undefined;
      }
      try {
        const loaded = await adapter.getNode(nodeId, { maxDepth: 2 });
        state.nodesById[loaded.id] = loaded;
        return loaded;
      } catch {
        return undefined;
      }
    });
    const inspectorProvider = new InspectorViewProvider(state);
    const assetProvider = new AssetManagerViewProvider(state);
    const slicingProvider = new SlicingViewProvider(state);
    const commentsProvider = new CommentsViewProvider(state);
    const designSystemProvider = new DesignSystemViewProvider(state);

    const connectionView = vscode.window.createTreeView("connectionView", {
      treeDataProvider: connectionProvider,
    });
    const designView = vscode.window.createTreeView("designBrowserView", {
      treeDataProvider: designProvider,
    });
    const inspectorView = vscode.window.createTreeView("inspectorView", {
      treeDataProvider: inspectorProvider,
    });
    const assetView = vscode.window.createTreeView("assetManagerView", {
      treeDataProvider: assetProvider,
    });
    const slicingView = vscode.window.createTreeView("slicingView", {
      treeDataProvider: slicingProvider,
    });
    const commentsView = vscode.window.createTreeView("commentsView", {
      treeDataProvider: commentsProvider,
    });
    const designSystemView = vscode.window.createTreeView("designSystemView", {
      treeDataProvider: designSystemProvider,
    });

    const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    const updateStatusBar = (): void => {
      const sel = state.selectedNode ? ` | ${state.selectedNode.name}` : "";
      statusBar.text = `$(layers) Figcraft: ${state.connection.state}${sel}`;
      statusBar.tooltip = state.connection.message;
      statusBar.command =
        state.connection.state === "connected"
          ? "figcraft.pullSelection"
          : "figcraft.checkConnection";
    };
    updateStatusBar();
    statusBar.show();

    const unsubscribeHealth = providerManager.onHealthChange((health) => {
      state.setProviderHealth(
        health.status,
        health.tools.map((t) => t.name),
        health.figmaPluginConnected,
      );
      updateStatusBar();
      connectionProvider.notifyChange();
      designProvider.notifyChange();
    });

    state.refreshConnection(getConfiguredServerPath());
    updateStatusBar();

    // Commands
    const checkConnection = vscode.commands.registerCommand(
      "figcraft.checkConnection",
      async () => {
        const health = await providerManager.connect(
          getConfiguredServerPath(),
          getConnectOptions(),
        );
        if (health.status.state === "connected") {
          vscode.window.showInformationMessage(health.status.message);
        } else if (health.status.state === "error") {
          vscode.window.showErrorMessage(health.status.message);
        } else {
          vscode.window.showWarningMessage(health.status.message);
        }
      },
    );

    const refreshConnection = vscode.commands.registerCommand(
      "figcraft.refreshConnection",
      async () => {
        const health = await providerManager.reconnect(
          getConfiguredServerPath(),
          getConnectOptions(),
        );
        if (health.status.state === "error") {
          vscode.window.showErrorMessage(health.status.message);
        }
      },
    );

    const RECENT_FILES_KEY = "figcraft.recentFiles";

    const ensureFullNode = async (node: DesignNode): Promise<DesignNode> => {
      const adapter = getAdapter(providerManager);
      if (!adapter) {
        return node;
      }
      try {
        const full = await adapter.getNode(node.id, { maxDepth: 10 });
        state.setSelectedNode(full);
        updateStatusBar();
        inspectorProvider.notifyChange();
        return full;
      } catch {
        return node;
      }
    };

    const openDesignFile = vscode.commands.registerCommand(
      "figcraft.openDesignFile",
      async () => {
        const adapter = getAdapter(providerManager);
        if (!adapter) {
          vscode.window.showWarningMessage(
            "Figcraft MCP server is not connected. Run Check Provider Connection first.",
          );
          return;
        }
        const recentFiles = context.globalState.get<string[]>(RECENT_FILES_KEY, []);
        let targetFilePath: string | undefined;

        if (recentFiles.length > 0) {
          const items: Array<vscode.QuickPickItem & { filePath?: string }> = [
            { label: "$(folder-opened) Browse for File...", description: "Select a .figcraft / .fig / .penpot / .sketch / .xd / .svg file" },
            ...recentFiles.map((f) => ({
              label: `$(file) ${path.basename(f)}`,
              description: f,
              filePath: f,
            })),
          ];
          const choice = await vscode.window.showQuickPick(items, {
            placeHolder: "Open a recent design file or browse",
          });
          if (!choice) {
            return;
          }
          targetFilePath = choice.filePath;
        }

        if (!targetFilePath) {
          const picked = await vscode.window.showOpenDialog({
            canSelectFiles: true,
            canSelectFolders: false,
            canSelectMany: false,
            filters: {
              "Design Files": ["figcraft", "fig", "penpot", "sketch", "xd", "svg", "json"],
            },
            openLabel: "Open in Figcraft",
          });
          targetFilePath = picked?.[0]?.fsPath;
        }

        if (!targetFilePath) {
          return;
        }
        try {
          const fileDir = path.dirname(targetFilePath);
          const wsRoot = getWorkspaceFolder()?.uri.fsPath;
          const insideWorkspace =
            wsRoot &&
            (fileDir === wsRoot || fileDir.startsWith(wsRoot + path.sep));
          let activeAdapter = adapter;
          if (!insideWorkspace && !extraReadRoots.has(fileDir)) {
            extraReadRoots.add(fileDir);
            await providerManager.reconnect(getConfiguredServerPath(), getConnectOptions());
            activeAdapter = getAdapter(providerManager) ?? adapter;
          }
          await activeAdapter.openFile(targetFilePath);
          const updatedRecent = [
            targetFilePath,
            ...recentFiles.filter((f) => f !== targetFilePath),
          ].slice(0, 10);
          await context.globalState.update(RECENT_FILES_KEY, updatedRecent);
          await vscode.commands.executeCommand("figcraft.refreshDesign");
          vscode.window.showInformationMessage(`Opened design file: ${targetFilePath}`);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`Failed to open design file: ${message}`);
        }
      },
    );

    const refreshDesign = vscode.commands.registerCommand("figcraft.refreshDesign", async () => {
      const adapter = getAdapter(providerManager);
      if (!adapter) {
        vscode.window.showWarningMessage(
          "Figcraft MCP server is not connected. Run Check Provider Connection first.",
        );
        designProvider.notifyChange();
        return;
      }

      try {
        const [pages, selection] = await Promise.all([
          adapter.getPages({ maxDepth: 3, maxNodes: 300 }),
          adapter.getSelection().catch(() => ({ nodeIds: [], nodes: [] })),
        ]);
        state.setPages(pages);
        if (selection.nodes.length > 0) {
          state.setSelectedNode(selection.nodes[0]);
        } else if (selection.nodeIds.length > 0) {
          state.setSelection(selection.nodeIds);
        } else if (pages[0]?.rootNodes[0]) {
          state.setSelectedNode(pages[0].rootNodes[0]);
        }
        updateStatusBar();
        designProvider.notifyChange();
        inspectorProvider.notifyChange();
        slicingProvider.notifyChange();
        try {
          const [comments, ds] = await Promise.all([
            adapter.listComments("open").catch(() => []),
            adapter.getDesignSystem().catch(() => undefined),
          ]);
          state.setComments(comments);
          state.setDesignSystem(ds);
          commentsProvider.notifyChange();
          designSystemProvider.notifyChange();
        } catch {
          // Non-fatal on older providers
        }
        vscode.window.showInformationMessage(
          `Loaded ${pages.length} page(s) (${pages.reduce((acc, p) => acc + p.rootNodes.length, 0)} top-level nodes).`,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Failed to refresh design context: ${message}`);
      }
    });

    const selectNode = vscode.commands.registerCommand(
      "figcraft.selectNode",
      async (node?: DesignNode) => {
        if (!node) {
          return;
        }
        state.setSelectedNode(node);
        inspectorProvider.notifyChange();

        const adapter = getAdapter(providerManager);
        if (adapter) {
          try {
            const detailed = await adapter.getNode(node.id, { detail: "full", maxDepth: 1 });
            state.setSelectedNode(detailed);
            inspectorProvider.notifyChange();
          } catch {
            // Keep basic node properties if detailed fetch fails.
          }
        }
      },
    );

    const copyProperty = vscode.commands.registerCommand(
      "figcraft.copyProperty",
      async (prop?: InspectorProp) => {
        if (!prop) {
          return;
        }
        await vscode.env.clipboard.writeText(prop.value);
        vscode.window.showInformationMessage(`Copied ${prop.label}: ${prop.value}`);
      },
    );

    const copyDesignContext = vscode.commands.registerCommand(
      "figcraft.copyDesignContext",
      async () => {
        const node = state.selectedNode;
        if (!node) {
          vscode.window.showWarningMessage("No design node selected.");
          return;
        }
        await vscode.env.clipboard.writeText(JSON.stringify(node, null, 2));
        vscode.window.showInformationMessage(`Copied design context for "${node.name}".`);
      },
    );

    const refreshSlicing = vscode.commands.registerCommand("figcraft.refreshSlicing", (nodeArg?: unknown) => {
      const targetNode = unwrapDesignNode(nodeArg) ?? state.selectedNode ?? state.currentPage?.rootNodes[0];
      if (!targetNode) {
        state.setSlicingBreakdown(undefined);
        slicingProvider.notifyChange();
        vscode.window.showWarningMessage(
          "No design node available. Load a design page or select a node first.",
        );
        return;
      }

      const breakdown = runDeterministicSlicing(targetNode);
      state.setSlicingBreakdown(breakdown);
      slicingProvider.notifyChange();
      vscode.window.showInformationMessage(
        `Slicing breakdown generated for "${targetNode.name}" (${breakdown.checklist.length} checklist items).`,
      );
    });

    const copyCssSuggestion = vscode.commands.registerCommand(
      "figcraft.copyCssSuggestion",
      async (nodeArg?: unknown) => {
        const node = unwrapDesignNode(nodeArg) ?? state.selectedNode;
        if (!node) {
          vscode.window.showWarningMessage("No design node selected.");
          return;
        }
        const profile = state.workspaceProfile;
        const tokenMatches =
          profile && profile.tokenFiles.length > 0
            ? matchNodeToTokens(
                node,
                parseWorkspaceTokens(profile.rootDir, profile.tokenFiles),
              )
            : [];
        const suggestion = generateCssSuggestion(node, { tokenMatches });
        await vscode.env.clipboard.writeText(suggestion.css);
        const note =
          suggestion.unsupported.length > 0
            ? ` (unsupported: ${suggestion.unsupported.join(", ")})`
            : "";
        vscode.window.showInformationMessage(`Copied CSS suggestion for "${node.name}"${note}.`);
      },
    );

    const copyTailwindSuggestion = vscode.commands.registerCommand(
      "figcraft.copyTailwindSuggestion",
      async (nodeArg?: unknown) => {
        const node = unwrapDesignNode(nodeArg) ?? state.selectedNode;
        if (!node) {
          vscode.window.showWarningMessage("No design node selected.");
          return;
        }
        const suggestion = generateTailwindSuggestion(node);
        await vscode.env.clipboard.writeText(suggestion.classString);
        const note =
          suggestion.unsupported.length > 0
            ? ` (unsupported: ${suggestion.unsupported.join(", ")})`
            : "";
        vscode.window.showInformationMessage(
          `Copied Tailwind classes for "${node.name}"${note}.`,
        );
      },
    );

    const copyReactSnippet = vscode.commands.registerCommand(
      "figcraft.copyReactSnippet",
      async (nodeArg?: unknown) => {
        const node = unwrapDesignNode(nodeArg) ?? state.selectedNode;
        if (!node) {
          vscode.window.showWarningMessage("No design node selected.");
          return;
        }
        const usesTailwind = state.workspaceProfile?.styling.includes("tailwind") ?? true;
        const snippet = generateFrameworkSnippet(node, {
          framework: state.workspaceProfile?.framework,
          styling: usesTailwind ? "tailwind" : "css",
        });
        await vscode.env.clipboard.writeText(snippet.code);
        vscode.window.showInformationMessage(
          `Copied React snippet "${snippet.componentName}" for "${node.name}".`,
        );
      },
    );

    const copyAiPromptPackForNode = async (rawNode: DesignNode): Promise<void> => {
      const node = await ensureFullNode(rawNode);
      const profile = state.workspaceProfile;
      const existingComponents =
        profile && profile.componentDirs.length > 0
          ? scanWorkspaceComponents(profile.rootDir, profile.componentDirs)
          : [];
      const tokenMatches =
        profile && profile.tokenFiles.length > 0
          ? matchNodeToTokens(
              node,
              parseWorkspaceTokens(profile.rootDir, profile.tokenFiles),
            )
          : [];
      const breakdown = runDeterministicSlicing(node);
      const pack = buildAiPromptPack({
        node,
        breakdown,
        workspaceProfile: profile,
        existingComponents,
        tokenMatches,
        exportedAssets: state.assetExports,
        acceptedAiNotes: state.getAcceptedAiRecommendations(),
      });
      await vscode.env.clipboard.writeText(pack);
      vscode.window.showInformationMessage(
        `Copied AI Prompt Pack for "${node.name}" (${existingComponents.length} components, ${tokenMatches.length} tokens).`,
      );
    };

    const copyAiPromptPack = vscode.commands.registerCommand(
      "figcraft.copyAiPromptPack",
      async (nodeArg?: unknown) => {
        const rawNode = unwrapDesignNode(nodeArg) ?? state.selectedNode;
        if (!rawNode) {
          vscode.window.showWarningMessage("No design node selected.");
          return;
        }
        await copyAiPromptPackForNode(rawNode);
      },
    );

    const compareDesignForNode = async (targetNode: DesignNode): Promise<void> => {
      const adapter = getAdapter(providerManager);
      if (!adapter) {
        vscode.window.showWarningMessage("Figcraft MCP server is not connected.");
        return;
      }
      const sourcePick = await vscode.window.showQuickPick(
        [
          {
            label: "$(device-mobile) Capture from Android Device (ADB)",
            description: "Run adb exec-out screencap -p",
            mode: "adb" as const,
          },
          {
            label: "$(file-media) Pick Image File...",
            description: "Select a PNG / JPG / WebP screenshot",
            mode: "file" as const,
          },
        ],
        { placeHolder: `Compare "${targetNode.name}" against...` },
      );
      if (!sourcePick) {
        return;
      }

      let imagePath: string | undefined;
      if (sourcePick.mode === "adb") {
        const adbPath =
          (vscode.workspace.getConfiguration("figcraft").get<string>("adbPath") ?? "adb").trim() ||
          "adb";
        let devices;
        try {
          devices = await listAdbDevices(adbPath);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(msg);
          return;
        }
        if (devices.length === 0) {
          vscode.window.showWarningMessage(
            "No online Android devices found. Start an emulator or connect a device with USB debugging.",
          );
          return;
        }
        let serial = devices[0].serial;
        if (devices.length > 1) {
          const pickedDevice = await vscode.window.showQuickPick(
            devices.map((d) => ({
              label: d.model ? `${d.model} (${d.serial})` : d.serial,
              serial: d.serial,
            })),
            { placeHolder: "Select Android device for screenshot capture" },
          );
          if (!pickedDevice) {
            return;
          }
          serial = pickedDevice.serial;
        }
        const wsRoot = getWorkspaceFolder()?.uri.fsPath;
        const captureTarget = wsRoot
          ? path.join(wsRoot, ".figcraft", "adb-capture.png")
          : path.join(os.tmpdir(), "figcraft-adb-capture.png");
        try {
          imagePath = await captureAdbScreenshot(captureTarget, serial, adbPath);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`ADB screenshot failed: ${msg}`);
          return;
        }
      } else {
        const picked = await vscode.window.showOpenDialog({
          canSelectFiles: true,
          canSelectFolders: false,
          canSelectMany: false,
          filters: { Images: ["png", "jpg", "jpeg", "webp"] },
          openLabel: "Compare with Design",
        });
        imagePath = picked?.[0]?.fsPath;
      }

      if (!imagePath) {
        return;
      }
      try {
        const result = await adapter.compareDesign(targetNode.id, imagePath);
        const lines = [
          `# Visual Diff Report — ${targetNode.name} (\`${targetNode.id}\`)`,
          "",
          `- **Changed:** ${result.changedPercent}%`,
          `- **Total Differing Layers:** ${result.total}`,
          ...(result.sameSize === false
            ? ["- **Warning:** Capture dimensions do not match frame dimensions."]
            : []),
          "",
          "## Top Differences",
          "",
          ...(result.differences.length === 0
            ? ["_No significant visual differences detected._"]
            : result.differences.slice(0, 25).map((d) => {
                const offset = d.offset ? ` (offset: x=${d.offset.x ?? 0}, y=${d.offset.y ?? 0})` : "";
                const pct = d.percent !== undefined ? ` — ${d.percent}%` : "";
                const note = d.note ? ` | ${d.note}` : "";
                return `- **${d.name}** (\`${d.id}\`, ${d.type}): \`${d.kind}\`${pct}${offset}${note}`;
              })),
        ];
        const report = lines.join("\n");
        await vscode.env.clipboard.writeText(report);
        const doc = await vscode.workspace.openTextDocument({
          content: report,
          language: "markdown",
        });
        await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
        vscode.window.showInformationMessage(
          `Visual diff complete (${result.changedPercent}% changed). Report copied to clipboard.`,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Visual diff failed: ${message}`);
      }
    };

    const compareDesignScreenshot = vscode.commands.registerCommand(
      "figcraft.compareDesignScreenshot",
      async (nodeArg?: unknown) => {
        const targetNode = unwrapDesignNode(nodeArg) ?? state.selectedNode;
        if (!targetNode) {
          vscode.window.showWarningMessage("No design node selected.");
          return;
        }
        await compareDesignForNode(targetNode);
      },
    );

    const openPreviewPanel = vscode.commands.registerCommand(
      "figcraft.openPreviewPanel",
      async (nodeArg?: unknown) => {
        const rawNode = unwrapDesignNode(nodeArg) ?? state.selectedNode;
        if (!rawNode) {
          vscode.window.showWarningMessage("No design node selected.");
          return;
        }
        const node = await ensureFullNode(rawNode);
        const usesTailwind = state.workspaceProfile?.styling.includes("tailwind") ?? true;
        const profile = state.workspaceProfile;
        const tokenMatches =
          profile && profile.tokenFiles.length > 0
            ? matchNodeToTokens(
                node,
                parseWorkspaceTokens(profile.rootDir, profile.tokenFiles),
              )
            : [];
        PreviewWebviewPanel.show(node, {
          framework: profile?.framework,
          styling: usesTailwind ? "tailwind" : "css",
          tokenMatches,
          onLoadNode: async (nodeId) => {
            const adapter = getAdapter(providerManager);
            if (!adapter) return state.nodesById[nodeId];
            try {
              return await adapter.getNode(nodeId, { maxDepth: 10 });
            } catch {
              return state.nodesById[nodeId];
            }
          },
          onSelectNode: (selected) => {
            state.setSelectedNode(selected);
            state.setSlicingBreakdown(runDeterministicSlicing(selected));
            updateStatusBar();
            inspectorProvider.notifyChange();
            slicingProvider.notifyChange();
          },
          onCopyPromptPack: copyAiPromptPackForNode,
          onCompareScreenshot: compareDesignForNode,
          onRequestImage: async (nodeId) => {
            const adapter = getAdapter(providerManager);
            if (!adapter) {
              vscode.window.showWarningMessage(
                "Figcraft MCP server is not connected. Run Check Provider Connection first.",
              );
              return undefined;
            }
            const { base64 } = await adapter.exportImage(nodeId, "PNG", 2);
            return base64;
          },
          onExportAsset: async (targetNode, format) => {
            const folder = getWorkspaceFolder();
            if (!folder) {
              vscode.window.showWarningMessage("Open a workspace folder before exporting assets.");
              return;
            }
            const adapter = getAdapter(providerManager);
            if (!adapter) {
              vscode.window.showWarningMessage("Figcraft MCP server is not connected.");
              return;
            }
            const defaultDir = state.workspaceProfile?.assetDirs[0] ?? "public/assets";
            const destInput = await vscode.window.showInputBox({
              prompt: `Export "${targetNode.name}" (${format}) to workspace directory`,
              value: defaultDir,
            });
            if (!destInput) {
              return;
            }
            try {
              const destDir = resolveWorkspaceDestination(folder.uri.fsPath, destInput);
              const { base64 } = await adapter.exportImage(targetNode.id, format, 2);
              const outcome = await writeExportedAsset({
                workspaceRoot: folder.uri.fsPath,
                destinationDir: destDir,
                nodeName: targetNode.name,
                format,
                base64,
                onConflict: async (existingPath) => {
                  const pick = await vscode.window.showQuickPick(["Skip", "Rename", "Overwrite"], {
                    placeHolder: `File exists: ${existingPath}`,
                  });
                  return (pick?.toLowerCase() as ConflictResolution) ?? "skip";
                },
              });
              if (outcome.status === "written" && outcome.filePath) {
                state.addAssetExport({
                  id: targetNode.id,
                  name: path.basename(outcome.filePath),
                  format,
                  path: outcome.filePath,
                });
                assetProvider.notifyChange();
                vscode.window.showInformationMessage(`Exported asset to ${outcome.filePath}`);
              }
            } catch (err) {
              const message = err instanceof Error ? err.message : String(err);
              vscode.window.showErrorMessage(`Failed to export asset: ${message}`);
            }
          },
          onSaveComponent: async (code, targetNode, extOverride) => {
            const folder = getWorkspaceFolder();
            if (!folder) {
              vscode.window.showWarningMessage("Open a workspace folder before saving a component.");
              return;
            }
            const ext =
              extOverride ??
              (profile?.framework === "vue"
                ? "vue"
                : profile?.framework === "svelte"
                  ? "svelte"
                  : profile?.framework === "flutter"
                    ? "dart"
                    : profile?.framework === "swiftui"
                      ? "swift"
                      : profile?.framework === "jetpack-compose"
                        ? "kt"
                        : "tsx");
            const compDir = profile?.componentDirs[0] ?? "src/components";
            const defaultRel = `${compDir}/${toPascalCase(targetNode.name)}.${ext}`;
            const relPath = await vscode.window.showInputBox({
              prompt: "Component output path (relative to workspace root)",
              value: defaultRel,
            });
            if (!relPath) {
              return;
            }
            try {
              const destDir = resolveWorkspaceDestination(
                folder.uri.fsPath,
                path.dirname(relPath),
              );
              const targetPath = path.join(destDir, path.basename(relPath));
              if (fs.existsSync(targetPath)) {
                const choice = await vscode.window.showQuickPick(["Cancel", "Overwrite"], {
                  placeHolder: `File already exists: ${targetPath}`,
                });
                if (choice !== "Overwrite") {
                  return;
                }
              }
              fs.mkdirSync(destDir, { recursive: true });
              fs.writeFileSync(targetPath, code, "utf8");
              vscode.window.showInformationMessage(`Saved component to ${targetPath}`);
            } catch (err) {
              const message = err instanceof Error ? err.message : String(err);
              vscode.window.showErrorMessage(`Failed to save component: ${message}`);
            }
          },
        });
      },
    );

    const setAiApiKey = vscode.commands.registerCommand("figcraft.setAiApiKey", async () => {
      const key = await vscode.window.showInputBox({
        prompt: "Enter API key for your custom AI endpoint (stored in VS Code SecretStorage)",
        password: true,
        ignoreFocusOut: true,
      });
      if (key === undefined) {
        return;
      }
      if (!key.trim()) {
        await context.secrets.delete(AI_API_KEY_SECRET);
        vscode.window.showInformationMessage("Cleared Figcraft AI API key.");
        return;
      }
      await context.secrets.store(AI_API_KEY_SECRET, key.trim());
      vscode.window.showInformationMessage("Saved Figcraft AI API key in SecretStorage.");
    });

    const enrichSlicingWithAi = vscode.commands.registerCommand(
      "figcraft.enrichSlicingWithAi",
      async () => {
        let breakdown = state.slicingBreakdown;
        if (!breakdown) {
          const targetNode = state.selectedNode ?? state.currentPage?.rootNodes[0];
          if (!targetNode) {
            vscode.window.showWarningMessage("No design node available to slice.");
            return;
          }
          breakdown = runDeterministicSlicing(targetNode);
          state.setSlicingBreakdown(breakdown);
        }

        const consent = await vscode.window.showInformationMessage(
          `Send deterministic slicing summary for "${breakdown.rootName}" to your configured AI provider? No source files will be modified.`,
          { modal: true },
          "Send to AI",
        );
        if (consent !== "Send to AI") {
          return;
        }

        const userPrompt = await vscode.window.showInputBox({
          prompt: "Optional focus or instructions for AI (leave empty for general recommendations)",
          placeHolder: "e.g. Suggest Tailwind components and responsive breakpoints",
        });
        if (userPrompt === undefined) {
          return;
        }

        const provider = await resolveAiProvider(context.secrets);
        const result = await enrichBreakdownWithAi(provider, {
          breakdown,
          workspaceProfile: state.workspaceProfile,
          userPrompt,
        });

        if (result.ai) {
          state.setAiRecommendations(result.ai);
          slicingProvider.notifyChange();
          vscode.window.showInformationMessage(
            `AI recommendations added (${provider.name}). Review in the Slicing view.`,
          );
        } else {
          vscode.window.showWarningMessage(
            `AI enrichment failed (deterministic slicing preserved): ${result.error ?? "unknown error"}`,
          );
        }
      },
    );

    const exportSlicingMarkdown = vscode.commands.registerCommand(
      "figcraft.exportSlicingMarkdown",
      async () => {
        const folder = getWorkspaceFolder();
        if (!folder) {
          vscode.window.showWarningMessage("Open a workspace folder before exporting Markdown.");
          return;
        }

        let breakdown = state.slicingBreakdown;
        if (!breakdown) {
          const targetNode = state.selectedNode ?? state.currentPage?.rootNodes[0];
          if (!targetNode) {
            vscode.window.showWarningMessage("No design node available to slice.");
            return;
          }
          breakdown = runDeterministicSlicing(targetNode);
          state.setSlicingBreakdown(breakdown);
          slicingProvider.notifyChange();
        }

        const safeSlug =
          breakdown.rootName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "slicing";
        const defaultRel = `docs/slicing-${safeSlug}.md`;
        const relPath = await vscode.window.showInputBox({
          prompt: "Markdown output path (relative to workspace root)",
          value: defaultRel,
        });
        if (!relPath) {
          return;
        }

        try {
          const destDir = resolveWorkspaceDestination(
            folder.uri.fsPath,
            path.dirname(relPath),
          );
          const targetPath = path.join(destDir, path.basename(relPath));
          if (fs.existsSync(targetPath)) {
            const choice = await vscode.window.showQuickPick(["Cancel", "Overwrite"], {
              placeHolder: `File already exists: ${targetPath}`,
            });
            if (choice !== "Overwrite") {
              return;
            }
          }
          fs.mkdirSync(destDir, { recursive: true });
          fs.writeFileSync(
            targetPath,
            serializeSlicingMarkdown(breakdown, {
              acceptedAiNotes: state.getAcceptedAiRecommendations(),
              completedChecklistIds: state.completedChecklistIds,
            }),
            "utf8",
          );
          vscode.window.showInformationMessage(`Exported slicing breakdown to ${targetPath}`);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`Failed to export slicing Markdown: ${message}`);
        }
      },
    );

    const exportAssets = vscode.commands.registerCommand(
      "figcraft.exportAssets",
      async (nodeArg?: unknown) => {
        const folder = getWorkspaceFolder();
        if (!folder) {
          vscode.window.showWarningMessage("Open a workspace folder before exporting assets.");
          return;
        }

        const adapter = getAdapter(providerManager);
        if (!adapter) {
          vscode.window.showWarningMessage(
            "Figcraft MCP server is not connected. Run Check Provider Connection first.",
          );
          return;
        }

        const directNode = unwrapDesignNode(nodeArg);
        const targets: Array<{ id: string; name: string }> = directNode
          ? [{ id: directNode.id, name: directNode.name }]
          : state.selectedNode
            ? [{ id: state.selectedNode.id, name: state.selectedNode.name }]
            : state.selection.map((id) => ({
                id,
                name: state.nodesById[id]?.name ?? id,
              }));

        if (targets.length === 0) {
          vscode.window.showWarningMessage("Select a design node first before exporting assets.");
          return;
        }

        const formatPick = await vscode.window.showQuickPick(["PNG", "JPG", "SVG", "PDF"], {
          placeHolder: "Select export format",
        });
        if (!formatPick) {
          return;
        }
        const format = formatPick as AssetFormat;

        let scale = 2;
        if (format === "PNG" || format === "JPG") {
          const scalePick = await vscode.window.showQuickPick(["1", "2", "3", "4"], {
            placeHolder: "Select export scale (default 2)",
          });
          if (!scalePick) {
            return;
          }
          scale = Number.parseInt(scalePick, 10);
        }

        const defaultDir = state.workspaceProfile?.assetDirs[0] ?? "src/assets";
        const destDir = await vscode.window.showInputBox({
          prompt: "Destination directory (relative to workspace root)",
          value: defaultDir,
        });
        if (destDir === undefined) {
          return;
        }

        let exportedCount = 0;
        for (const target of targets) {
          try {
            const { base64 } = await adapter.exportImage(target.id, format, scale);
            const outcome = await writeExportedAsset({
              workspaceRoot: folder.uri.fsPath,
              destinationDir: destDir,
              nodeName: target.name,
              format,
              base64,
              onConflict: async (existingPath) => {
                const choice = await vscode.window.showQuickPick(
                  [
                    { label: "Skip", value: "skip" as ConflictResolution },
                    { label: "Rename", value: "rename" as ConflictResolution },
                    { label: "Overwrite", value: "overwrite" as ConflictResolution },
                  ],
                  { placeHolder: `File already exists: ${existingPath}` },
                );
                return choice?.value ?? "skip";
              },
            });
            if (outcome.status === "written" && outcome.filePath) {
              exportedCount += 1;
              state.addAssetExport({
                id: target.id,
                name: target.name,
                format,
                path: outcome.filePath,
              });
            }
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            vscode.window.showErrorMessage(`Failed to export "${target.name}": ${message}`);
          }
        }

        assetProvider.notifyChange();
        if (exportedCount > 0) {
          vscode.window.showInformationMessage(`Exported ${exportedCount} asset(s).`);
        }
      },
    );

    const copyAssetPath = vscode.commands.registerCommand(
      "figcraft.copyAssetPath",
      async (asset?: AssetExport) => {
        if (!asset?.path) {
          return;
        }
        await vscode.env.clipboard.writeText(asset.path);
        vscode.window.showInformationMessage(`Copied asset path: ${asset.path}`);
      },
    );

    const acceptAiRecommendation = vscode.commands.registerCommand(
      "figcraft.acceptAiRecommendation",
      (itemArg?: unknown) => {
        const rec = itemArg as { nodeId?: string } | undefined;
        if (rec?.nodeId) {
          state.setAiRecommendationDecision(rec.nodeId, "accepted");
          slicingProvider.notifyChange();
        }
      },
    );

    const dismissAiRecommendation = vscode.commands.registerCommand(
      "figcraft.dismissAiRecommendation",
      (itemArg?: unknown) => {
        const rec = itemArg as { nodeId?: string } | undefined;
        if (rec?.nodeId) {
          state.setAiRecommendationDecision(rec.nodeId, "dismissed");
          slicingProvider.notifyChange();
        }
      },
    );

    const toggleChecklistItem = vscode.commands.registerCommand(
      "figcraft.toggleChecklistItem",
      (itemArg?: unknown) => {
        const item = itemArg as { id?: string } | undefined;
        if (item?.id) {
          state.toggleChecklistItem(item.id);
          slicingProvider.notifyChange();
        }
      },
    );

    const pullSelection = vscode.commands.registerCommand("figcraft.pullSelection", async () => {
      const adapter = getAdapter(providerManager);
      if (!adapter) {
        vscode.window.showWarningMessage(
          "Figcraft MCP server is not connected. Run Check Provider Connection first.",
        );
        return;
      }
      try {
        const sel = await adapter.getSelection();
        if (sel.nodes.length === 0 && sel.nodeIds.length === 0) {
          vscode.window.showInformationMessage("No active selection reported by Figcraft.");
          return;
        }
        let target = sel.nodes[0];
        if (!target && sel.nodeIds[0]) {
          target = await adapter.getNode(sel.nodeIds[0]);
        }
        if (target) {
          state.setSelectedNode(target);
          state.setSlicingBreakdown(runDeterministicSlicing(target));
          updateStatusBar();
          inspectorProvider.notifyChange();
          slicingProvider.notifyChange();
          vscode.window.showInformationMessage(`Selected "${target.name}" (${target.id}).`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Failed to pull selection: ${message}`);
      }
    });

    const jumpToNode = vscode.commands.registerCommand("figcraft.jumpToNode", async () => {
      const nodes = Object.values(state.nodesById);
      if (nodes.length === 0) {
        vscode.window.showWarningMessage("No nodes loaded yet. Refresh Design Context first.");
        return;
      }
      const picked = await vscode.window.showQuickPick(
        nodes.map((n) => ({
          label: n.name,
          description: `${n.type} (${n.id})`,
          node: n,
        })),
        { placeHolder: "Jump to design node by name or ID" },
      );
      if (!picked) {
        return;
      }
      state.setSelectedNode(picked.node);
      state.setSlicingBreakdown(runDeterministicSlicing(picked.node));
      updateStatusBar();
      inspectorProvider.notifyChange();
      slicingProvider.notifyChange();
    });

    const exportFigcraftTokens = vscode.commands.registerCommand(
      "figcraft.exportFigcraftTokens",
      async () => {
        const folder = getWorkspaceFolder();
        if (!folder) {
          vscode.window.showWarningMessage("Open a workspace folder before exporting tokens.");
          return;
        }
        const adapter = getAdapter(providerManager);
        if (!adapter) {
          vscode.window.showWarningMessage("Figcraft MCP server is not connected.");
          return;
        }
        const format = await vscode.window.showQuickPick(["CSS Variables (.css)", "JSON (.json)"], {
          placeHolder: "Select token export format",
        });
        if (!format) {
          return;
        }
        try {
          const tokens = await adapter.listTokens();
          if (tokens.length === 0) {
            vscode.window.showInformationMessage("No tokens returned by Figcraft.");
            return;
          }
          const isCss = format.startsWith("CSS");
          const defaultRel = isCss ? "src/styles/figcraft-tokens.css" : "src/styles/figcraft-tokens.json";
          const relPath = await vscode.window.showInputBox({
            prompt: "Token output path (relative to workspace root)",
            value: defaultRel,
          });
          if (!relPath) {
            return;
          }
          const destDir = resolveWorkspaceDestination(folder.uri.fsPath, path.dirname(relPath));
          const targetPath = path.join(destDir, path.basename(relPath));
          if (fs.existsSync(targetPath)) {
            const choice = await vscode.window.showQuickPick(["Cancel", "Overwrite"], {
              placeHolder: `File already exists: ${targetPath}`,
            });
            if (choice !== "Overwrite") {
              return;
            }
          }
          const content = isCss
            ? `:root {\n${tokens
                .map((t) => `  --${t.name.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase()}: ${String(t.value ?? "")};`)
                .join("\n")}\n}\n`
            : `${JSON.stringify(tokens, null, 2)}\n`;
          fs.mkdirSync(destDir, { recursive: true });
          fs.writeFileSync(targetPath, content, "utf8");
          state.setWorkspaceProfile(getActiveWorkspaceProfile());
          vscode.window.showInformationMessage(`Exported ${tokens.length} tokens to ${targetPath}`);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`Failed to export Figcraft tokens: ${message}`);
        }
      },
    );

    const exportSlicingAssets = vscode.commands.registerCommand(
      "figcraft.exportSlicingAssets",
      async () => {
        const folder = getWorkspaceFolder();
        if (!folder) {
          vscode.window.showWarningMessage("Open a workspace folder before exporting assets.");
          return;
        }
        const adapter = getAdapter(providerManager);
        if (!adapter) {
          vscode.window.showWarningMessage("Figcraft MCP server is not connected.");
          return;
        }
        const breakdown = state.slicingBreakdown;
        if (!breakdown || breakdown.assetRequirements.length === 0) {
          vscode.window.showInformationMessage("No asset requirements in current slicing breakdown.");
          return;
        }
        const format = (await vscode.window.showQuickPick(["PNG", "SVG", "JPG"], {
          placeHolder: `Batch export ${breakdown.assetRequirements.length} assets as...`,
        })) as AssetFormat | undefined;
        if (!format) {
          return;
        }
        const defaultDir = state.workspaceProfile?.assetDirs[0] ?? "public/assets";
        const destInput = await vscode.window.showInputBox({
          prompt: "Destination directory (relative to workspace root)",
          value: defaultDir,
        });
        if (!destInput) {
          return;
        }
        const destDir = resolveWorkspaceDestination(folder.uri.fsPath, destInput);
        let exported = 0;
        const errors: string[] = [];
        for (const req of breakdown.assetRequirements) {
          try {
            const result = await adapter.exportImage(req.nodeId, format, 2);
            const written = await writeExportedAsset({
              workspaceRoot: folder.uri.fsPath,
              destinationDir: destDir,
              nodeName: req.name,
              format: result.format,
              base64: result.base64,
              onConflict: async () => "rename",
            });
            if (written.status === "written" && written.filePath) {
              state.addAssetExport({
                id: req.nodeId,
                name: path.basename(written.filePath),
                format: result.format,
                path: written.filePath,
              });
              exported += 1;
            }
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            errors.push(`${req.name}: ${message}`);
          }
        }
        assetProvider.notifyChange();
        const summary = `Batch exported ${exported}/${breakdown.assetRequirements.length} assets to ${destDir}.`;
        if (errors.length > 0) {
          vscode.window.showWarningMessage(`${summary} Errors: ${errors.join("; ")}`);
        } else {
          vscode.window.showInformationMessage(summary);
        }
      },
    );

    const copyMobileSnippet = vscode.commands.registerCommand(
      "figcraft.copyMobileSnippet",
      async (nodeArg?: unknown) => {
        const node = unwrapDesignNode(nodeArg) ?? state.selectedNode;
        if (!node) {
          vscode.window.showWarningMessage("No design node selected.");
          return;
        }
        const picked = await vscode.window.showQuickPick(
          [
            { label: "React Native (StyleSheet)", target: "react-native" as MobileTarget, nativewind: false },
            { label: "React Native (NativeWind)", target: "react-native" as MobileTarget, nativewind: true },
            { label: "Flutter (Dart)", target: "flutter" as MobileTarget, nativewind: false },
            { label: "SwiftUI (Swift)", target: "swiftui" as MobileTarget, nativewind: false },
            { label: "Jetpack Compose (Kotlin)", target: "jetpack-compose" as MobileTarget, nativewind: false },
          ],
          { placeHolder: `Generate mobile snippet for "${node.name}"` },
        );
        if (!picked) {
          return;
        }
        const snippet = generateMobileSnippet(node, {
          target: picked.target,
          nativewind: picked.nativewind,
        });
        await vscode.env.clipboard.writeText(snippet.code);
        vscode.window.showInformationMessage(
          `Copied ${picked.label} snippet "${snippet.componentName}".`,
        );
      },
    );

    const toggleReadyForDevFilter = vscode.commands.registerCommand(
      "figcraft.toggleReadyForDevFilter",
      () => {
        const active = state.toggleReadyForDevFilter();
        designProvider.notifyChange();
        vscode.window.showInformationMessage(
          active
            ? "Design Browser: Showing Ready for dev nodes only."
            : "Design Browser: Showing all nodes.",
        );
      },
    );

    const refreshComments = vscode.commands.registerCommand(
      "figcraft.refreshComments",
      async () => {
        const adapter = getAdapter(providerManager);
        if (!adapter) {
          vscode.window.showWarningMessage("Figcraft MCP server is not connected.");
          return;
        }
        try {
          const comments = await adapter.listComments("open");
          state.setComments(comments);
          commentsProvider.notifyChange();
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`Failed to load comments: ${message}`);
        }
      },
    );

    const addComment = vscode.commands.registerCommand(
      "figcraft.addComment",
      async (nodeArg?: unknown) => {
        const adapter = getAdapter(providerManager);
        if (!adapter) {
          vscode.window.showWarningMessage("Figcraft MCP server is not connected.");
          return;
        }
        const node = unwrapDesignNode(nodeArg) ?? state.selectedNode;
        if (!node) {
          vscode.window.showWarningMessage("Select a design node first to anchor the comment.");
          return;
        }
        const text = await vscode.window.showInputBox({
          prompt: `Add comment on "${node.name}" (${node.id})`,
          placeHolder: "e.g. @Designer please confirm padding on mobile",
        });
        if (!text?.trim()) {
          return;
        }
        try {
          await adapter.addComment(node, text.trim());
          await vscode.commands.executeCommand("figcraft.refreshComments");
          vscode.window.showInformationMessage(`Added comment on "${node.name}".`);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`Failed to add comment: ${message}`);
        }
      },
    );

    const replyComment = vscode.commands.registerCommand(
      "figcraft.replyComment",
      async (itemArg?: unknown) => {
        const adapter = getAdapter(providerManager);
        if (!adapter) {
          vscode.window.showWarningMessage("Figcraft MCP server is not connected.");
          return;
        }
        const thread = itemArg as { comment?: { id: string; text: string } } | undefined;
        if (!thread?.comment?.id) {
          return;
        }
        const text = await vscode.window.showInputBox({
          prompt: `Reply to "${thread.comment.text}"`,
          placeHolder: "Write your reply...",
        });
        if (!text?.trim()) {
          return;
        }
        try {
          await adapter.replyComment(thread.comment.id, text.trim());
          await vscode.commands.executeCommand("figcraft.refreshComments");
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`Failed to reply: ${message}`);
        }
      },
    );

    const resolveComment = vscode.commands.registerCommand(
      "figcraft.resolveComment",
      async (itemArg?: unknown) => {
        const adapter = getAdapter(providerManager);
        if (!adapter) {
          vscode.window.showWarningMessage("Figcraft MCP server is not connected.");
          return;
        }
        const thread = itemArg as { comment?: { id: string; resolved?: boolean } } | undefined;
        if (!thread?.comment?.id) {
          return;
        }
        try {
          await adapter.resolveComment(thread.comment.id, !thread.comment.resolved);
          await vscode.commands.executeCommand("figcraft.refreshComments");
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`Failed to update comment status: ${message}`);
        }
      },
    );

    const convertAndOpenFig = vscode.commands.registerCommand(
      "figcraft.convertAndOpenFig",
      async () => {
        const launch = (() => {
          try {
            return resolveServerLaunch(getConfiguredServerPath(), getConnectOptions());
          } catch {
            return undefined;
          }
        })();
        if (!launch || launch.mode !== "figcraft-cli") {
          vscode.window.showWarningMessage(
            "Configure figcraft.serverPath to figcraft-cli (or storytold/figcraft) first.",
          );
          return;
        }
        const picked = await vscode.window.showOpenDialog({
          canSelectFiles: true,
          canSelectFolders: false,
          canSelectMany: false,
          filters: { "Design Imports": ["fig", "penpot", "sketch", "xd", "svg"] },
          openLabel: "Convert to .figcraft & Open",
        });
        const inputUri = picked?.[0];
        if (!inputUri) {
          return;
        }
        const defaultOut = defaultFigcraftOutputPath(inputUri.fsPath);
        const outPath = await vscode.window.showInputBox({
          prompt: "Output .figcraft path",
          value: defaultOut,
        });
        if (!outPath) {
          return;
        }
        try {
          const convertedPath = await convertToFigcraft(launch.command, inputUri.fsPath, outPath);
          const fileDir = path.dirname(convertedPath);
          if (!extraReadRoots.has(fileDir)) {
            extraReadRoots.add(fileDir);
          }
          await providerManager.reconnect(getConfiguredServerPath(), getConnectOptions());
          const adapter = getAdapter(providerManager);
          if (adapter) {
            await adapter.openFile(convertedPath);
            await vscode.commands.executeCommand("figcraft.refreshDesign");
          }
          vscode.window.showInformationMessage(`Converted and opened: ${convertedPath}`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`Failed to convert .fig file: ${msg}`);
        }
      },
    );

    const showWorkspace = vscode.commands.registerCommand("figcraft.showWorkspace", () => {
      const folder = getWorkspaceFolder();
      if (!folder) {
        vscode.window.showInformationMessage("No workspace folder open.");
        return;
      }
      const profile = getActiveWorkspaceProfile();
      state.setWorkspaceProfile(profile);
      const summary = profile
        ? `Workspace: ${folder.uri.fsPath} | Framework: ${profile.framework} | Styling: ${profile.styling.join(", ") || "none detected"}`
        : `Active workspace: ${folder.uri.fsPath}`;
      vscode.window.showInformationMessage(summary);
    });

    // React to configuration changes for figcraft.serverPath.
    const configListener = vscode.workspace.onDidChangeConfiguration(async (e) => {
      if (e.affectsConfiguration("figcraft.serverPath")) {
        await providerManager.disconnect();
        state.refreshConnection(getConfiguredServerPath());
        connectionProvider.notifyChange();
      }
    });

    const providerDisposable: vscode.Disposable = {
      dispose: () => {
        unsubscribeHealth();
        void providerManager.disconnect();
      },
    };

    registerFigcraftLmTools(context, {
      state,
      getAdapter: () => getAdapter(providerManager),
      getWorkspaceRoot: () => getWorkspaceFolder()?.uri.fsPath,
    });

    context.subscriptions.push(
      statusBar,
      connectionView,
      designView,
      inspectorView,
      assetView,
      slicingView,
      commentsView,
      designSystemView,
      checkConnection,
      refreshConnection,
      openDesignFile,
      convertAndOpenFig,
      refreshDesign,
      toggleReadyForDevFilter,
      refreshComments,
      addComment,
      replyComment,
      resolveComment,
      selectNode,
      pullSelection,
      jumpToNode,
      exportFigcraftTokens,
      exportSlicingAssets,
      toggleChecklistItem,
      copyProperty,
      copyDesignContext,
      exportAssets,
      copyAssetPath,
      copyCssSuggestion,
      copyTailwindSuggestion,
      copyReactSnippet,
      copyMobileSnippet,
      copyAiPromptPack,
      compareDesignScreenshot,
      openPreviewPanel,
      exportSlicingMarkdown,
      setAiApiKey,
      enrichSlicingWithAi,
      acceptAiRecommendation,
      dismissAiRecommendation,
      refreshSlicing,
      showWorkspace,
      configListener,
      providerDisposable,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`Figcraft extension activation failed: ${message}`);
  }
}

export async function deactivate(): Promise<void> {
  if (activeProviderManager) {
    await activeProviderManager.disconnect();
    activeProviderManager = undefined;
  }
}
