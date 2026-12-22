import * as vscode from "vscode";
import { FigcraftState } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

type SystemElement =
  | { kind: "message"; label: string }
  | { kind: "group"; label: string; items: SystemElement[] }
  | { kind: "prop"; label: string; value: string; icon: string };

/**
 * Design System view provider.
 *
 * Displays document variables/theme modes, shared styles, and font installation status.
 */
export class DesignSystemViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(private readonly state: FigcraftState) {
    super();
  }

  public getTreeItem(element: unknown): vscode.TreeItem {
    const el = element as SystemElement;
    if (el.kind === "message") {
      return createMessageTreeItem(el.label);
    }
    if (el.kind === "group") {
      const item = new vscode.TreeItem(el.label, vscode.TreeItemCollapsibleState.Expanded);
      item.contextValue = "figcraftSystemGroup";
      return item;
    }

    const item = new vscode.TreeItem(`${el.label}: ${el.value}`, vscode.TreeItemCollapsibleState.None);
    item.iconPath = new vscode.ThemeIcon(el.icon);
    item.contextValue = "figcraftProperty";
    item.command = {
      command: "figcraft.copyProperty",
      title: "Copy Value",
      arguments: [{ kind: "prop", label: el.label, value: el.value }],
    };
    return item;
  }

  public getChildren(element?: unknown): vscode.TreeItem[] {
    const el = element as SystemElement | undefined;
    if (!el) {
      const ds = this.state.designSystem;
      if (!ds) {
        return [
          {
            kind: "message",
            label:
              this.state.connection.state === "connected"
                ? "No design system loaded (run Refresh Design Context)"
                : "Connect to FigCraft MCP to inspect design system",
          },
        ] as unknown as vscode.TreeItem[];
      }

      const groups: SystemElement[] = [];
      groups.push({
        kind: "group",
        label: `Variables & Themes (${ds.variables.length})`,
        items:
          ds.variables.length > 0
            ? ds.variables.map((v) => ({
                kind: "prop",
                label: v.path ? `${v.path}/${v.name}` : v.name,
                value: typeof v.value === "string" ? v.value : JSON.stringify(v.value ?? ""),
                icon: "symbol-color",
              }))
            : [{ kind: "message", label: "No variables defined" }],
      });

      groups.push({
        kind: "group",
        label: `Shared Styles (${ds.styles.length})`,
        items:
          ds.styles.length > 0
            ? ds.styles.map((s) => ({
                kind: "prop",
                label: s.name,
                value: s.type ?? "style",
                icon: "symbol-misc",
              }))
            : [{ kind: "message", label: "No shared styles" }],
      });

      groups.push({
        kind: "group",
        label: `Fonts (${ds.fonts.length})`,
        items:
          ds.fonts.length > 0
            ? ds.fonts.map((f) => ({
                kind: "prop",
                label: f.family,
                value: `${f.styles.join(", ") || "Regular"} (${
                  f.installed === false ? "not installed" : "installed"
                })`,
                icon: f.installed === false ? "warning" : "text-size",
              }))
            : [{ kind: "message", label: "No font data" }],
      });

      return groups as unknown as vscode.TreeItem[];
    }

    if (el.kind === "group") {
      return el.items as unknown as vscode.TreeItem[];
    }
    return [];
  }
}
