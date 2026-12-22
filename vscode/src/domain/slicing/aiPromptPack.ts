import type { AssetExport } from "../../figcraftState";
import type { WorkspaceProfile } from "../../workspace/awareness";
import type { WorkspaceComponent } from "../../workspace/componentScanner";
import type { DesignNode } from "../design/models";
import { generateCssSuggestion } from "../suggestion/cssMapper";
import { generateTailwindSuggestion } from "../suggestion/tailwindMapper";
import type { TokenMatch } from "../suggestion/tokenMatcher";
import type { AiComponentRecommendation } from "./aiSlicing";
import { serializeSlicingMarkdown } from "./markdownSerializer";
import { runDeterministicSlicing, type SlicingBreakdown } from "./slicingEngine";

export interface AiPromptPackInput {
  node: DesignNode;
  breakdown?: SlicingBreakdown;
  workspaceProfile?: WorkspaceProfile;
  existingComponents?: WorkspaceComponent[];
  tokenMatches?: TokenMatch[];
  exportedAssets?: AssetExport[];
  acceptedAiNotes?: AiComponentRecommendation[];
}

function summarizeNodeTree(node: DesignNode, depth = 0): string[] {
  const indent = "  ".repeat(depth);
  const w = node.geometry?.width !== undefined ? Math.round(node.geometry.width) : "?";
  const h = node.geometry?.height !== undefined ? Math.round(node.geometry.height) : "?";
  const text = node.characters ? ` text="${node.characters.slice(0, 60)}"` : "";
  const fill = node.fills?.find((f) => f.visible !== false && f.color?.hex)?.color?.hex;
  const fillTag = fill ? ` fill=${fill}` : "";
  const font = node.typography?.fontSize ? ` font=${node.typography.fontSize}px` : "";
  const lines = [`${indent}- ${node.name} (${node.type}, id: \`${node.id}\`, ${w}x${h}${fillTag}${font}${text})`];
  if (depth < 5) {
    for (const child of node.children) {
      lines.push(...summarizeNodeTree(child, depth + 1));
    }
  }
  return lines;
}

/**
 * Builds a high-signal Implementation Brief for AI coding agents
 * combining design spec, matched workspace tokens, existing components,
 * exported asset paths, and deterministic slicing breakdown.
 */
export function buildAiPromptPack(input: AiPromptPackInput): string {
  const {
    node,
    breakdown = runDeterministicSlicing(node),
    workspaceProfile,
    existingComponents = [],
    tokenMatches = [],
    exportedAssets = [],
    acceptedAiNotes = [],
  } = input;

  const css = generateCssSuggestion(node, { tokenMatches, includeChildren: true });
  const tw = generateTailwindSuggestion(node);
  const out: string[] = [];

  out.push(`# AI Implementation Brief — ${node.name} (\`${node.id}\`)`);
  out.push("");
  out.push("Implement this UI component accurately using the design specs, workspace tokens, and existing components below.");
  out.push("");

  out.push("## 1. Target Workspace Environment");
  if (workspaceProfile) {
    out.push(`- **Framework:** \`${workspaceProfile.framework}\``);
    out.push(`- **Styling:** \`${workspaceProfile.styling.join(", ") || "css"}\``);
    out.push(`- **Component Dirs:** ${workspaceProfile.componentDirs.join(", ") || "none"}`);
    out.push(`- **Asset Dirs:** ${workspaceProfile.assetDirs.join(", ") || "none"}`);
  } else {
    out.push("- Workspace profile not detected.");
  }
  out.push("");

  out.push("## 2. Existing Reusable Components (Prefer Reusing)");
  if (existingComponents.length === 0) {
    out.push("_None scanned._");
  } else {
    for (const c of existingComponents) {
      const props = c.propsSummary ? ` — props: \`${c.propsSummary}\`` : "";
      out.push(`- **${c.name}** (\`${c.filePath}\`)${props}`);
    }
  }
  out.push("");

  out.push("## 3. Matched Workspace Tokens (Prefer Using CSS Variables)");
  if (tokenMatches.length === 0) {
    out.push("_No matching workspace tokens._");
  } else {
    for (const t of tokenMatches) {
      out.push(`- \`${t.cssVar}\` = \`${t.value}\` (matched \`${t.matchedOn}\` in \`${t.sourceFile}\`)`);
    }
  }
  out.push("");

  if (exportedAssets.length > 0) {
    out.push("## 4. Exported Asset Paths");
    for (const a of exportedAssets) {
      out.push(`- **${a.name}** (${a.format}, node \`${a.id}\`): \`${a.path ?? a.name}\``);
    }
    out.push("");
  }

  out.push("## 5. Design Hierarchy & Measurements");
  out.push(...summarizeNodeTree(node));
  out.push("");

  out.push("## 6. Reference CSS & Tailwind");
  if (tw.classString) {
    out.push(`- **Root Tailwind:** \`${tw.classString}\``);
  }
  out.push("```css");
  out.push(css.css);
  out.push("```");
  out.push("");

  out.push("## 7. Slicing Breakdown");
  out.push(serializeSlicingMarkdown(breakdown, { acceptedAiNotes }));

  return out.join("\n");
}
