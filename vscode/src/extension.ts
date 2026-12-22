import * as vscode from "vscode";
import { FigcraftState } from "./figcraftState";
import { ProviderProcessManager } from "./provider/ProviderProcessManager";
import { getWorkspaceFolder } from "./workspace";
import { ConnectionViewProvider } from "./views/ConnectionView";
import { DesignBrowserViewProvider } from "./views/DesignBrowserView";
import { InspectorViewProvider } from "./views/InspectorView";
import { AssetManagerViewProvider } from "./views/AssetManagerView";
import { SlicingViewProvider } from "./views/SlicingView";

let activeProviderManager: ProviderProcessManager | undefined;

function getConfiguredServerPath(): string | undefined {
  return vscode.workspace.getConfiguration("figcraft").get<string>("serverPath");
}

export function activate(context: vscode.ExtensionContext): void {
  try {
    const state = new FigcraftState();
    const providerManager = new ProviderProcessManager();
    activeProviderManager = providerManager;

    // Workspace detection: notify when no folder is open.
    if (!getWorkspaceFolder()) {
      vscode.window.showInformationMessage(
        "No workspace folder open. Open a folder to enable workspace features.",
      );
    }

    // Views
    const connectionProvider = new ConnectionViewProvider(state);
    const designProvider = new DesignBrowserViewProvider(state);
    const inspectorProvider = new InspectorViewProvider(state);
    const assetProvider = new AssetManagerViewProvider(state);
    const slicingProvider = new SlicingViewProvider(state);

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

    const unsubscribeHealth = providerManager.onHealthChange((health) => {
      state.setProviderHealth(
        health.status,
        health.tools.map((t) => t.name),
        health.figmaPluginConnected,
      );
      connectionProvider.notifyChange();
    });

    state.refreshConnection(getConfiguredServerPath());

    // Commands
    const checkConnection = vscode.commands.registerCommand(
      "figcraft.checkConnection",
      async () => {
        const health = await providerManager.connect(getConfiguredServerPath());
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
        const health = await providerManager.reconnect(getConfiguredServerPath());
        if (health.status.state === "error") {
          vscode.window.showErrorMessage(health.status.message);
        }
      },
    );

    const refreshDesign = vscode.commands.registerCommand("figcraft.refreshDesign", () => {
      if (state.designContextAvailable) {
        vscode.window.showInformationMessage("Design context refreshed.");
      } else {
        vscode.window.showWarningMessage("No design context available.");
      }
      designProvider.notifyChange();
    });

    const refreshSlicing = vscode.commands.registerCommand("figcraft.refreshSlicing", () => {
      if (state.slicingAvailable) {
        vscode.window.showInformationMessage("Slicing result refreshed.");
      } else {
        vscode.window.showWarningMessage("No slicing result available.");
      }
      slicingProvider.notifyChange();
    });

    const showWorkspace = vscode.commands.registerCommand("figcraft.showWorkspace", () => {
      const folder = getWorkspaceFolder();
      if (folder) {
        vscode.window.showInformationMessage(`Active workspace: ${folder.uri.fsPath}`);
      } else {
        vscode.window.showInformationMessage("No workspace folder open.");
      }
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

    context.subscriptions.push(
      connectionView,
      designView,
      inspectorView,
      assetView,
      slicingView,
      checkConnection,
      refreshConnection,
      refreshDesign,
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
