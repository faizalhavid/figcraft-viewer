import * as vscode from "vscode";
import { FigcraftState } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

/**
 * Inspector view provider.
 *
 * Displays the currently selected node ids (once selection sync lands in
 * Phase 2). In Phase 0 it shows an informative empty state.
 */
export class InspectorViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(private readonly state: FigcraftState) {
    super();
  }

  public getTreeItem(element: unknown): vscode.TreeItem {
    return createMessageTreeItem("");
  }

  public getChildren(): vscode.TreeItem[] {
    const message =
      this.state.selection.length > 0
        ? `Selected nodes: ${this.state.selection.join(", ")}`
        : "No node selected";
    return [createMessageTreeItem(message)];
  }
}
