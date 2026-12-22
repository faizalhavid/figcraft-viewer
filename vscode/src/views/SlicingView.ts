import * as vscode from "vscode";
import { FigcraftState } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

/**
 * Slicing view provider.
 *
 * Shows whether a deterministic slicing breakdown has been generated.
 * The slicing engine itself lands in Phase 4.
 */
export class SlicingViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(private readonly state: FigcraftState) {
    super();
  }

  public getTreeItem(element: unknown): vscode.TreeItem {
    return createMessageTreeItem("");
  }

  public getChildren(): vscode.TreeItem[] {
    const message = this.state.slicingAvailable
      ? "Slicing result available"
      : "No slicing result yet";
    return [createMessageTreeItem(message)];
  }
}
