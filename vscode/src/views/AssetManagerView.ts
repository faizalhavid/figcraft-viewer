import * as vscode from "vscode";
import { FigcraftState } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

/**
 * Asset Manager view provider.
 *
 * Lists exported assets once the asset export adapter lands (Phase 3).
 */
export class AssetManagerViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(private readonly state: FigcraftState) {
    super();
  }

  public getTreeItem(element: unknown): vscode.TreeItem {
    return createMessageTreeItem("");
  }

  public getChildren(): vscode.TreeItem[] {
    const message =
      this.state.assetExports.length > 0
        ? `Exported assets (${this.state.assetExports.length})`
        : "No exported assets yet";
    return [createMessageTreeItem(message)];
  }
}
