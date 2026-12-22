import * as vscode from "vscode";
import type { DesignNode } from "../domain/design/models";
import { matchNodeToTokens, parseWorkspaceTokens } from "../domain/suggestion/tokenMatcher";
import { FigcraftState } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

interface InspectorGroup {
  kind: "group";
  label: string;
  items: InspectorProp[];
}

export interface InspectorProp {
  kind: "prop";
  label: string;
  value: string;
}

type InspectorElement = { kind: "message"; label: string } | InspectorGroup | InspectorProp;

export function buildInspectorGroups(node: DesignNode): InspectorGroup[] {
  const groups: InspectorGroup[] = [];

  const identity: InspectorProp[] = [
    { kind: "prop", label: "Name", value: node.name },
    { kind: "prop", label: "ID", value: node.id },
    { kind: "prop", label: "Type", value: node.type },
  ];
  if (node.componentName || node.componentId) {
    identity.push({
      kind: "prop",
      label: "Component",
      value: node.componentName ?? node.componentId ?? "",
    });
  }
  groups.push({ kind: "group", label: "Identity", items: identity });

  if (node.geometry) {
    const g = node.geometry;
    const items: InspectorProp[] = [];
    if (g.x !== undefined) items.push({ kind: "prop", label: "X", value: `${g.x}px` });
    if (g.y !== undefined) items.push({ kind: "prop", label: "Y", value: `${g.y}px` });
    if (g.width !== undefined) items.push({ kind: "prop", label: "Width", value: `${g.width}px` });
    if (g.height !== undefined) items.push({ kind: "prop", label: "Height", value: `${g.height}px` });
    if (g.rotation !== undefined) items.push({ kind: "prop", label: "Rotation", value: `${g.rotation}deg` });
    if (g.opacity !== undefined || node.opacity !== undefined) {
      items.push({ kind: "prop", label: "Opacity", value: String(g.opacity ?? node.opacity) });
    }
    if (items.length > 0) {
      groups.push({ kind: "group", label: "Dimensions & Position", items });
    }
  }

  if (node.layout) {
    const l = node.layout;
    const items: InspectorProp[] = [];
    if (l.layoutMode) items.push({ kind: "prop", label: "Layout Mode", value: l.layoutMode });
    if (l.primaryAxisAlign) items.push({ kind: "prop", label: "Primary Align", value: l.primaryAxisAlign });
    if (l.counterAxisAlign) items.push({ kind: "prop", label: "Counter Align", value: l.counterAxisAlign });
    if (l.itemSpacing !== undefined) items.push({ kind: "prop", label: "Gap", value: `${l.itemSpacing}px` });
    if (l.padding) {
      const p = l.padding;
      items.push({
        kind: "prop",
        label: "Padding",
        value: `${p.top ?? 0}px ${p.right ?? 0}px ${p.bottom ?? 0}px ${p.left ?? 0}px`,
      });
    }
    if (items.length > 0) {
      groups.push({ kind: "group", label: "Layout", items });
    }
  }

  const visual: InspectorProp[] = [];
  if (node.fills) {
    node.fills.forEach((f, idx) => {
      const val = f.color?.hex ?? f.type;
      visual.push({ kind: "prop", label: `Fill ${idx + 1}`, value: val });
    });
  }
  if (node.strokes) {
    node.strokes.forEach((s, idx) => {
      const val = `${s.weight ?? 1}px ${s.color?.hex ?? s.type}`;
      visual.push({ kind: "prop", label: `Stroke ${idx + 1}`, value: val });
    });
  }
  if (node.cornerRadius !== undefined) {
    const val = Array.isArray(node.cornerRadius)
      ? node.cornerRadius.map((r) => `${r}px`).join(" ")
      : `${node.cornerRadius}px`;
    visual.push({ kind: "prop", label: "Border Radius", value: val });
  }
  if (node.effects) {
    node.effects.forEach((e, idx) => {
      visual.push({
        kind: "prop",
        label: `Effect ${idx + 1}`,
        value: `${e.type}${e.radius !== undefined ? ` (${e.radius}px)` : ""}`,
      });
    });
  }
  if (visual.length > 0) {
    groups.push({ kind: "group", label: "Visual", items: visual });
  }

  if (node.typography) {
    const t = node.typography;
    const items: InspectorProp[] = [];
    if (t.fontFamily) items.push({ kind: "prop", label: "Font Family", value: t.fontFamily });
    if (t.fontSize !== undefined) items.push({ kind: "prop", label: "Font Size", value: `${t.fontSize}px` });
    if (t.fontWeight !== undefined) items.push({ kind: "prop", label: "Font Weight", value: String(t.fontWeight) });
    if (t.lineHeight !== undefined) items.push({ kind: "prop", label: "Line Height", value: String(t.lineHeight) });
    if (t.letterSpacing !== undefined) items.push({ kind: "prop", label: "Letter Spacing", value: `${t.letterSpacing}px` });
    if (t.textAlignHorizontal) items.push({ kind: "prop", label: "Text Align", value: t.textAlignHorizontal });
    if (items.length > 0) {
      groups.push({ kind: "group", label: "Typography", items });
    }
  }

  if (node.variableBindings && Object.keys(node.variableBindings).length > 0) {
    groups.push({
      kind: "group",
      label: "Variables",
      items: Object.entries(node.variableBindings).map(([k, v]) => ({
        kind: "prop",
        label: k,
        value: v,
      })),
    });
  }

  if (node.unsupportedProperties && node.unsupportedProperties.length > 0) {
    groups.push({
      kind: "group",
      label: "Unsupported",
      items: node.unsupportedProperties.map((p) => ({
        kind: "prop",
        label: p,
        value: "unsupported",
      })),
    });
  }

  return groups;
}

/**
 * Inspector view provider.
 *
 * Displays structured layout, visual, typography, and identity properties
 * for the currently selected node.
 */
export class InspectorViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(private readonly state: FigcraftState) {
    super();
  }

  public getTreeItem(element: unknown): vscode.TreeItem {
    const el = element as InspectorElement;
    if (el.kind === "message") {
      return createMessageTreeItem(el.label);
    }
    if (el.kind === "group") {
      const item = new vscode.TreeItem(el.label, vscode.TreeItemCollapsibleState.Expanded);
      item.contextValue = "figcraftInspectorGroup";
      return item;
    }

    const item = new vscode.TreeItem(`${el.label}: ${el.value}`, vscode.TreeItemCollapsibleState.None);
    item.contextValue = "figcraftProperty";
    item.command = {
      command: "figcraft.copyProperty",
      title: "Copy Property Value",
      arguments: [el],
    };
    return item;
  }

  public getChildren(element?: unknown): vscode.TreeItem[] {
    const el = element as InspectorElement | undefined;
    if (!el) {
      const node = this.state.selectedNode;
      if (!node) {
        const msg =
          this.state.selection.length > 0
            ? `Selected node IDs: ${this.state.selection.join(", ")} (refresh to inspect)`
            : "No node selected";
        return [{ kind: "message", label: msg }] as unknown as vscode.TreeItem[];
      }
      const groups = buildInspectorGroups(node);
      const profile = this.state.workspaceProfile;
      if (profile && profile.tokenFiles.length > 0) {
        const tokens = parseWorkspaceTokens(profile.rootDir, profile.tokenFiles);
        const matches = matchNodeToTokens(node, tokens);
        if (matches.length > 0) {
          groups.push({
            kind: "group",
            label: "Matched Workspace Tokens",
            items: matches.map((m) => ({
              kind: "prop",
              label: `${m.matchedOn} → ${m.cssVar}`,
              value: `${m.value} (${m.sourceFile})`,
            })),
          });
        }
      }
      return groups as unknown as vscode.TreeItem[];
    }
    if (el.kind === "group") {
      return el.items as unknown as vscode.TreeItem[];
    }
    return [];
  }
}
