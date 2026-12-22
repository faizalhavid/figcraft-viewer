import type { AiComponentRecommendation } from "./aiSlicing";
import type { SlicingBreakdown, SlicingTreeNode } from "./slicingEngine";

export interface SlicingMarkdownOptions {
  acceptedAiNotes?: AiComponentRecommendation[];
  completedChecklistIds?: Record<string, boolean>;
}

function renderTree(node: SlicingTreeNode, depth = 0): string[] {
  const indent = "  ".repeat(depth);
  const tag = node.isSuggestion ? ` [${node.role} | suggestion]` : ` [${node.role}]`;
  const note = node.note ? ` — ${node.note}` : "";
  const lines = [`${indent}- **${node.name}** (${node.type}, node: \`${node.nodeId}\`)${tag}${note}`];
  for (const child of node.children) {
    lines.push(...renderTree(child, depth + 1));
  }
  return lines;
}

/**
 * Serializes a SlicingBreakdown into deterministic Markdown with source node references.
 */
export function serializeSlicingMarkdown(
  breakdown: SlicingBreakdown,
  options?: SlicingMarkdownOptions,
): string {
  const sections: string[] = [];

  sections.push(`# Slicing Breakdown — ${breakdown.rootName}`);
  sections.push("");
  sections.push(`- **Root Node ID:** \`${breakdown.rootNodeId}\``);
  sections.push(`- **Algorithm Version:** \`${breakdown.algorithmVersion}\``);
  sections.push("");

  sections.push("## Implementation Tree");
  sections.push("");
  sections.push(...renderTree(breakdown.tree));
  sections.push("");

  sections.push("## Component Candidates");
  sections.push("");
  if (breakdown.componentCandidates.length === 0) {
    sections.push("_None detected._");
  } else {
    for (const c of breakdown.componentCandidates) {
      const badge = c.isSuggestion ? " _(suggestion)_" : "";
      sections.push(`- **${c.name}** (node: \`${c.nodeId}\`)${badge}: ${c.reason}`);
    }
  }
  sections.push("");

  sections.push("## Asset Requirements");
  sections.push("");
  if (breakdown.assetRequirements.length === 0) {
    sections.push("_None detected._");
  } else {
    for (const a of breakdown.assetRequirements) {
      sections.push(`- **${a.name}** (node: \`${a.nodeId}\`): ${a.reason}`);
    }
  }
  sections.push("");

  sections.push("## Implementation Checklist");
  sections.push("");
  if (breakdown.checklist.length === 0) {
    sections.push("_No checklist items._");
  } else {
    for (const item of breakdown.checklist) {
      const mark = options?.completedChecklistIds?.[item.id] ? "x" : " ";
      sections.push(`- [${mark}] ${item.id}: ${item.label} (node: \`${item.nodeId}\`)`);
    }
  }
  sections.push("");

  if (breakdown.warnings.length > 0) {
    sections.push("## Warnings & Ambiguities");
    sections.push("");
    for (const w of breakdown.warnings) {
      sections.push(`- \`${w.nodeId}\`: ${w.message}`);
    }
    sections.push("");
  }

  const acceptedAi = options?.acceptedAiNotes ?? [];
  if (acceptedAi.length > 0) {
    sections.push("## Accepted AI Recommendations (Optional)");
    sections.push("");
    for (const rec of acceptedAi) {
      const reuse = rec.existingComponent ? ` _(reuse: \`${rec.existingComponent}\`)_` : "";
      sections.push(`- \`${rec.nodeId}\`: ${rec.recommendation}${reuse}`);
    }
    sections.push("");
  }

  return sections.join("\n");
}
