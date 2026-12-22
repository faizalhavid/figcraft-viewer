import * as vscode from "vscode";
import type { SlicingTreeNode } from "../domain/slicing/slicingEngine";
import { FigcraftState } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

type SlicingElement =
  | { kind: "message"; label: string }
  | { kind: "section"; label: string; items: SlicingElement[] }
  | { kind: "treeNode"; node: SlicingTreeNode }
  | { kind: "checklistItem"; id: string; label: string; checked: boolean }
  | {
      kind: "aiRecommendation";
      nodeId: string;
      label: string;
      status: "accepted" | "dismissed" | "pending";
    };

/**
 * Slicing view provider.
 *
 * Displays the deterministic slicing breakdown: implementation tree,
 * component candidates, asset requirements, checklist, and warnings.
 */
export class SlicingViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(private readonly state: FigcraftState) {
    super();
  }

  public getTreeItem(element: unknown): vscode.TreeItem {
    const el = element as SlicingElement;
    if (el.kind === "message") {
      return createMessageTreeItem(el.label);
    }
    if (el.kind === "section") {
      const item = new vscode.TreeItem(el.label, vscode.TreeItemCollapsibleState.Expanded);
      item.contextValue = "figcraftSlicingSection";
      return item;
    }
    if (el.kind === "checklistItem") {
      const prefix = el.checked ? "[x]" : "[ ]";
      const item = new vscode.TreeItem(`${prefix} ${el.label}`, vscode.TreeItemCollapsibleState.None);
      item.contextValue = "figcraftChecklistItem";
      item.command = {
        command: "figcraft.toggleChecklistItem",
        title: "Toggle Checklist Item",
        arguments: [el],
      };
      return item;
    }
    if (el.kind === "aiRecommendation") {
      const item = new vscode.TreeItem(el.label, vscode.TreeItemCollapsibleState.None);
      item.description = `[${el.status}]`;
      item.contextValue = "figcraftAiRecommendation";
      return item;
    }

    const { node } = el;
    const item = new vscode.TreeItem(
      node.name,
      node.children.length > 0
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None,
    );
    item.description = node.isSuggestion
      ? `[${node.role} | suggestion] (${node.nodeId})`
      : `[${node.role}] (${node.nodeId})`;
    item.contextValue = "figcraftSlicingNode";
    return item;
  }

  public getChildren(element?: unknown): vscode.TreeItem[] {
    const el = element as SlicingElement | undefined;
    if (!el) {
      const breakdown = this.state.slicingBreakdown;
      if (!breakdown) {
        return [
          {
            kind: "message",
            label: "No slicing breakdown yet (select a node and run Figcraft: Refresh Slicing)",
          },
        ] as unknown as vscode.TreeItem[];
      }

      const sections: SlicingElement[] = [
        {
          kind: "section",
          label: `Implementation Tree (${breakdown.rootName})`,
          items: [{ kind: "treeNode", node: breakdown.tree }],
        },
        {
          kind: "section",
          label: `Component Candidates (${breakdown.componentCandidates.length})`,
          items: breakdown.componentCandidates.map((c) => ({
            kind: "message",
            label: `${c.name} (${c.nodeId})${c.isSuggestion ? " [suggestion]" : ""} — ${c.reason}`,
          })),
        },
        {
          kind: "section",
          label: `Asset Requirements (${breakdown.assetRequirements.length})`,
          items: breakdown.assetRequirements.map((a) => ({
            kind: "message",
            label: `${a.name} (${a.nodeId}) — ${a.reason}`,
          })),
        },
        {
          kind: "section",
          label: `Checklist (${breakdown.checklist.length})`,
          items: breakdown.checklist.map((c) => ({
            kind: "checklistItem" as const,
            id: c.id,
            label: `${c.id}: ${c.label} (${c.nodeId})`,
            checked: Boolean(this.state.completedChecklistIds[c.id]),
          })),
        },
      ];

      if (breakdown.warnings.length > 0) {
        sections.push({
          kind: "section",
          label: `Warnings (${breakdown.warnings.length})`,
          items: breakdown.warnings.map((w) => ({
            kind: "message",
            label: `${w.nodeId}: ${w.message}`,
          })),
        });
      }

      if (this.state.aiRecommendations) {
        const ai = this.state.aiRecommendations;
        const aiItems: SlicingElement[] = [
          { kind: "message", label: `Summary: ${ai.summary}` },
          ...ai.componentRecommendations.map((r) => ({
            kind: "aiRecommendation" as const,
            nodeId: r.nodeId,
            label: `Component (${r.nodeId}): ${r.recommendation}${r.existingComponent ? ` [reuse: ${r.existingComponent}]` : ""}`,
            status: this.state.aiRecommendationDecisions[r.nodeId] ?? "pending",
          })),
          ...ai.implementationOrder.map((step, idx) => ({
            kind: "message" as const,
            label: `Step ${idx + 1}: ${step}`,
          })),
          ...ai.responsiveNotes.map((note) => ({
            kind: "message" as const,
            label: `Responsive: ${note}`,
          })),
        ];
        sections.push({
          kind: "section",
          label: "AI Recommendations (Optional)",
          items: aiItems,
        });
      }

      return sections as unknown as vscode.TreeItem[];
    }

    if (el.kind === "section") {
      return el.items as unknown as vscode.TreeItem[];
    }
    if (el.kind === "treeNode") {
      return el.node.children.map((child) => ({
        kind: "treeNode",
        node: child,
      })) as unknown as vscode.TreeItem[];
    }
    return [];
  }
}
