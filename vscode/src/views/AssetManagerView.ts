import * as vscode from "vscode";
import { FigcraftState, type AssetExport } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

type AssetElement = { kind: "message"; label: string } | { kind: "asset"; asset: AssetExport };

/**
 * Asset Manager view provider.
 *
 * Lists exported assets with format, workspace path, and copy-path action.
 */
export class AssetManagerViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(private readonly state: FigcraftState) {
    super();
  }

  public getTreeItem(element: unknown): vscode.TreeItem {
    const el = element as AssetElement;
    if (el.kind === "message") {
      return createMessageTreeItem(el.label);
    }

    const { asset } = el;
    const item = new vscode.TreeItem(
      `${asset.name} (${asset.format})`,
      vscode.TreeItemCollapsibleState.None,
    );
    item.description = asset.path ?? "exported";
    item.contextValue = "figcraftAsset";
    if (asset.path) {
      item.command = {
        command: "figcraft.copyAssetPath",
        title: "Copy Asset Path",
        arguments: [asset],
      };
    }
    return item;
  }

  public getChildren(): vscode.TreeItem[] {
    if (this.state.assetExports.length === 0) {
      return [
        {
          kind: "message",
          label: "No exported assets yet (run Figcraft: Export Selected Assets)",
        },
      ] as unknown as vscode.TreeItem[];
    }

    return this.state.assetExports.map((asset) => ({
      kind: "asset",
      asset,
    })) as unknown as vscode.TreeItem[];
  }
}
