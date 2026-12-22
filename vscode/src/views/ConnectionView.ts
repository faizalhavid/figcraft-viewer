import * as vscode from "vscode";
import { FigcraftState } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

/**
 * Connection view provider.
 *
 * Displays the current provider connection status, discovered tool count,
 * and Figma plugin prerequisite status.
 */
export class ConnectionViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(private readonly state: FigcraftState) {
    super();
  }

  public getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  public getChildren(): vscode.TreeItem[] {
    const items: vscode.TreeItem[] = [
      createMessageTreeItem(`Status: ${this.state.connection.state}`),
      createMessageTreeItem(this.state.connection.message),
    ];

    if (this.state.connection.state === "connected") {
      items.push(createMessageTreeItem(`MCP Tools: ${this.state.providerTools.length}`));
      items.push(
        createMessageTreeItem(
          this.state.figmaPluginConnected
            ? "Figma Plugin: Connected"
            : "Figma Plugin: Not detected (open Figma Desktop + FigCraft plugin)",
        ),
      );
    }

    return items;
  }
}
