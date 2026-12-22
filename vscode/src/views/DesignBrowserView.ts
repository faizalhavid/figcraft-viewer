import * as vscode from "vscode";
import { FigcraftState } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

/**
 * Design Browser view provider.
 *
 * Shows whether a design context is available. The hierarchy itself is
 * rendered by this view once the provider adapter lands (Phase 2).
 */
export class DesignBrowserViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(private readonly state: FigcraftState) {
    super();
  }

  public getTreeItem(element: unknown): vscode.TreeItem {
    return createMessageTreeItem("");
  }

  public getChildren(): vscode.TreeItem[] {
    const label = this.state.designContextAvailable
      ? "Design Context (available)"
      : "Design Context (unavailable)";
    return [createMessageTreeItem(label)];
  }
}
