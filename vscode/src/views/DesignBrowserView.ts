import * as vscode from "vscode";
import type { DesignNode } from "../domain/design/models";
import { FigcraftState } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

type BrowserElement =
  | { kind: "message"; label: string }
  | { kind: "page"; label: string; children: DesignNode[]; expanded?: boolean }
  | { kind: "node"; node: DesignNode };

function nodeHasReadyForDev(node: DesignNode): boolean {
  if (node.devStatus === "readyForDev") {
    return true;
  }
  return node.children.some(nodeHasReadyForDev);
}

export function filterReadyForDevNodes(nodes: DesignNode[]): DesignNode[] {
  const out: DesignNode[] = [];
  for (const node of nodes) {
    if (node.devStatus === "readyForDev") {
      out.push(node);
    } else if (node.children.length > 0) {
      const filteredChildren = filterReadyForDevNodes(node.children);
      if (filteredChildren.length > 0) {
        out.push({ ...node, children: filteredChildren });
      }
    }
  }
  return out;
}

function getNodeIcon(node: DesignNode): vscode.ThemeIcon {
  const hasImageFill = node.fills?.some((f) => f.type === "IMAGE" && f.visible !== false);
  if (hasImageFill) {
    return new vscode.ThemeIcon("file-media");
  }
  switch (node.type) {
    case "COMPONENT":
    case "COMPONENT_SET":
      return new vscode.ThemeIcon("symbol-class");
    case "INSTANCE":
      return new vscode.ThemeIcon("symbol-interface");
    case "TEXT":
      return new vscode.ThemeIcon("symbol-string");
    case "VECTOR":
    case "BOOLEAN_OPERATION":
      return new vscode.ThemeIcon("symbol-misc");
    case "FRAME":
    case "GROUP":
    case "SECTION":
      return new vscode.ThemeIcon("layout");
    default:
      return new vscode.ThemeIcon("symbol-field");
  }
}

/**
 * Design Browser view provider.
 *
 * Displays the current Figma page hierarchy with lazy child loading and
 * click-to-select synchronization with the Inspector view.
 */
export class DesignBrowserViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(
    private readonly state: FigcraftState,
    private readonly loadNodeChildren?: (nodeId: string) => Promise<DesignNode | undefined>,
  ) {
    super();
  }

  public getTreeItem(element: unknown): vscode.TreeItem {
    const el = element as BrowserElement;
    if (el.kind === "message") {
      return createMessageTreeItem(el.label);
    }
    if (el.kind === "page") {
      const collapsible =
        el.children.length > 0
          ? el.expanded
            ? vscode.TreeItemCollapsibleState.Expanded
            : vscode.TreeItemCollapsibleState.Collapsed
          : vscode.TreeItemCollapsibleState.None;
      const item = new vscode.TreeItem(el.label, collapsible);
      item.iconPath = new vscode.ThemeIcon("file");
      item.contextValue = "figcraftPage";
      return item;
    }

    const { node } = el;
    const expandable = node.children.length > 0 || node.childIds.length > 0 || node.hasMoreChildren;
    const item = new vscode.TreeItem(
      node.name,
      expandable
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None,
    );
    const statusBadge =
      node.devStatus === "readyForDev"
        ? " [Ready for dev]"
        : node.devStatus === "completed"
          ? " [Completed]"
          : "";
    item.description = `${node.type} (${node.id})${statusBadge}`;
    item.iconPath = getNodeIcon(node);
    item.contextValue = "figcraftNode";
    item.command = {
      command: "figcraft.selectNode",
      title: "Select Design Node",
      arguments: [node],
    };
    return item;
  }

  public async getChildren(element?: unknown): Promise<vscode.TreeItem[]> {
    // Note: VS Code calls getTreeItem on each item returned by getChildren.
    // We return BrowserElement objects cast cleanly via base class override.
    return (await this.resolveElements(element as BrowserElement | undefined)) as unknown as vscode.TreeItem[];
  }

  private async resolveElements(element?: BrowserElement): Promise<BrowserElement[]> {
    if (!element) {
      if (this.state.pages.length === 0) {
        return [
          {
            kind: "message",
            label:
              this.state.connection.state === "connected"
                ? "No design page loaded (run Figcraft: Refresh Design Context)"
                : "Connect to FigCraft MCP to browse designs",
          },
        ];
      }
      const pages = this.state.readyForDevOnly
        ? this.state.pages
            .map((p) => ({ ...p, rootNodes: filterReadyForDevNodes(p.rootNodes) }))
            .filter((p) => p.rootNodes.length > 0)
        : this.state.pages;
      if (this.state.readyForDevOnly && pages.length === 0) {
        return [
          {
            kind: "message",
            label: "No Ready for dev nodes found (click filter icon to show all)",
          },
        ];
      }
      return pages.map((page, idx) => ({
        kind: "page" as const,
        label: `Page: ${page.name}`,
        children: page.rootNodes,
        expanded: idx === 0,
      }));
    }

    if (element.kind === "page") {
      return element.children.map((node) => ({ kind: "node", node }));
    }

    if (element.kind === "node") {
      let node = element.node;
      if (node.children.length === 0 && (node.hasMoreChildren || node.childIds.length > 0) && this.loadNodeChildren) {
        const loaded = await this.loadNodeChildren(node.id);
        if (loaded) {
          node = loaded;
        }
      }
      return node.children.map((child) => ({ kind: "node", node: child }));
    }

    return [];
  }
}
