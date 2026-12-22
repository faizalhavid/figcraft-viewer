import * as vscode from "vscode";

/**
 * Base class for Figcraft tree view providers.
 *
 * Provides a change notification (onDidChangeTreeData) so views can refresh
 * when the shared state changes.
 */
export abstract class BaseFigcraftTreeViewProvider implements vscode.TreeDataProvider<unknown> {
  private readonly changeEmitter: vscode.EventEmitter<unknown> = new vscode.EventEmitter();

  public readonly onDidChangeTreeData: vscode.Event<unknown> = this.changeEmitter.event;

  public notifyChange(): void {
    this.changeEmitter.fire(undefined);
  }

  public abstract getTreeItem(element: unknown): vscode.TreeItem;

  public abstract getChildren(element?: unknown): vscode.ProviderResult<vscode.TreeItem[]>;
}

/**
 * Creates a non-expandable tree item with the given label.
 */
export function createMessageTreeItem(label: string): vscode.TreeItem {
  return new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
}
