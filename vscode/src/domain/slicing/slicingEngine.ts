import type { DesignNode } from "../design/models";

export const SLICING_ALGORITHM_VERSION = "1.0.0";

export type SlicingNodeRole =
  | "layout-group"
  | "component-candidate"
  | "repeated-item"
  | "text"
  | "image"
  | "interactive-candidate"
  | "primitive";

export interface SlicingTreeNode {
  nodeId: string;
  name: string;
  type: string;
  role: SlicingNodeRole;
  isSuggestion: boolean;
  note?: string;
  children: SlicingTreeNode[];
}

export interface ComponentCandidate {
  nodeId: string;
  name: string;
  reason: string;
  isSuggestion: boolean;
}

export interface AssetRequirement {
  nodeId: string;
  name: string;
  reason: string;
}

export interface SlicingChecklistItem {
  id: string;
  label: string;
  nodeId: string;
  role: SlicingNodeRole;
}

export interface SlicingWarning {
  nodeId: string;
  message: string;
}

export interface SlicingBreakdown {
  algorithmVersion: string;
  rootNodeId: string;
  rootName: string;
  tree: SlicingTreeNode;
  componentCandidates: ComponentCandidate[];
  assetRequirements: AssetRequirement[];
  checklist: SlicingChecklistItem[];
  warnings: SlicingWarning[];
}

const INTERACTIVE_NAME_RE = /\b(button|btn|input|field|select|dropdown|checkbox|radio|toggle|switch|tab|link)\b/i;
const GENERIC_NAME_RE = /^(Frame|Group|Rectangle|Ellipse|Vector)\s+\d+$/i;

function nodeSignature(node: DesignNode): string {
  const w = node.geometry?.width !== undefined ? Math.round(node.geometry.width) : "x";
  const h = node.geometry?.height !== undefined ? Math.round(node.geometry.height) : "x";
  return `${node.type}:${node.children.length}:${w}x${h}`;
}

function classifyRole(node: DesignNode, isRepeated: boolean): {
  role: SlicingNodeRole;
  isSuggestion: boolean;
  note?: string;
} {
  if (node.type === "TEXT") {
    return { role: "text", isSuggestion: false };
  }

  const hasImageFill = node.fills?.some((f) => f.type === "IMAGE" && f.visible !== false);
  if (hasImageFill || node.type === "VECTOR") {
    return {
      role: "image",
      isSuggestion: false,
      note: hasImageFill ? "Image fill" : "Vector graphic",
    };
  }

  if (INTERACTIVE_NAME_RE.test(node.name)) {
    return {
      role: "interactive-candidate",
      isSuggestion: true,
      note: "Interactive element inferred from node name",
    };
  }

  if (node.type === "INSTANCE" || node.type === "COMPONENT" || node.componentId) {
    return {
      role: "component-candidate",
      isSuggestion: false,
      note: node.componentName ? `Instance of ${node.componentName}` : "Component/Instance",
    };
  }

  if (isRepeated) {
    return {
      role: "repeated-item",
      isSuggestion: true,
      note: "Repeated sibling structure (candidate for reusable component)",
    };
  }

  if (
    node.layout?.layoutMode === "HORIZONTAL" ||
    node.layout?.layoutMode === "VERTICAL" ||
    node.children.length > 0
  ) {
    return {
      role: "layout-group",
      isSuggestion: false,
      note: node.layout?.layoutMode ? `Auto-layout (${node.layout.layoutMode})` : undefined,
    };
  }

  return { role: "primitive", isSuggestion: false };
}

/**
 * Deterministically converts a normalized DesignNode tree into a structured slicing breakdown.
 * Same input + algorithmVersion always produces the exact same output.
 */
export function runDeterministicSlicing(root: DesignNode): SlicingBreakdown {
  const componentCandidates: ComponentCandidate[] = [];
  const assetRequirements: AssetRequirement[] = [];
  const checklist: SlicingChecklistItem[] = [];
  const warnings: SlicingWarning[] = [];

  let checkIndex = 1;

  const visit = (node: DesignNode, isRepeated: boolean): SlicingTreeNode => {
    const { role, isSuggestion, note } = classifyRole(node, isRepeated);

    if (role === "component-candidate" || role === "repeated-item") {
      componentCandidates.push({
        nodeId: node.id,
        name: node.name,
        reason: note ?? role,
        isSuggestion,
      });
    }

    if (role === "image") {
      assetRequirements.push({
        nodeId: node.id,
        name: node.name,
        reason: note ?? "Asset",
      });
    }

    if (node.type === "GROUP" && node.children.length >= 3 && !node.layout?.layoutMode) {
      warnings.push({
        nodeId: node.id,
        message: `Group "${node.name}" has ${node.children.length} children without auto-layout; verify responsive container structure.`,
      });
    }
    if (GENERIC_NAME_RE.test(node.name) && node.children.length > 0) {
      warnings.push({
        nodeId: node.id,
        message: `Generic node name "${node.name}" on container; consider semantic naming.`,
      });
    }

    if (
      role === "layout-group" ||
      role === "component-candidate" ||
      role === "repeated-item" ||
      role === "interactive-candidate" ||
      role === "image"
    ) {
      checklist.push({
        id: `CHK-${String(checkIndex++).padStart(2, "0")}`,
        label: `Implement ${role} "${node.name}"`,
        nodeId: node.id,
        role,
      });
    }

    const sigCounts = new Map<string, number>();
    for (const child of node.children) {
      const sig = nodeSignature(child);
      sigCounts.set(sig, (sigCounts.get(sig) ?? 0) + 1);
    }

    const children = node.children.map((child) => {
      const repeated = (sigCounts.get(nodeSignature(child)) ?? 0) >= 2;
      return visit(child, repeated);
    });

    return {
      nodeId: node.id,
      name: node.name,
      type: node.type,
      role,
      isSuggestion,
      note,
      children,
    };
  };

  const tree = visit(root, false);

  return {
    algorithmVersion: SLICING_ALGORITHM_VERSION,
    rootNodeId: root.id,
    rootName: root.name,
    tree,
    componentCandidates,
    assetRequirements,
    checklist,
    warnings,
  };
}
