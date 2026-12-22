import type { WorkspaceProfile } from "../../workspace/awareness";
import type { SlicingBreakdown, SlicingTreeNode } from "./slicingEngine";

export interface AiSlicingInput {
  breakdown: SlicingBreakdown;
  workspaceProfile?: WorkspaceProfile;
  userPrompt?: string;
}

export interface AiComponentRecommendation {
  nodeId: string;
  recommendation: string;
  existingComponent?: string;
}

export interface AiSlicingRecommendation {
  summary: string;
  componentRecommendations: AiComponentRecommendation[];
  implementationOrder: string[];
  responsiveNotes: string[];
  rawText?: string;
}

export interface AiSlicingProvider {
  readonly id: string;
  readonly name: string;
  enrich(input: AiSlicingInput): Promise<AiSlicingRecommendation>;
}

export function collectBreakdownNodeIds(node: SlicingTreeNode, ids = new Set<string>()): Set<string> {
  ids.add(node.nodeId);
  for (const child of node.children) {
    collectBreakdownNodeIds(child, ids);
  }
  return ids;
}

/**
 * Builds a structured prompt from deterministic slicing output and optional workspace context.
 */
export function buildAiSlicingPrompt(input: AiSlicingInput): string {
  const { breakdown, workspaceProfile, userPrompt } = input;
  const parts: string[] = [
    "You are a frontend architecture assistant. Review this deterministic Figma slicing breakdown and provide concise implementation recommendations.",
    "Do NOT invent node IDs; reference existing nodeId values from the breakdown.",
    "Respond ONLY with JSON matching:",
    '{"summary":"...","componentRecommendations":[{"nodeId":"...","recommendation":"...","existingComponent":"optional"}],"implementationOrder":["..."],"responsiveNotes":["..."]}',
    "",
    `Root: ${breakdown.rootName} (${breakdown.rootNodeId})`,
    `Tree: ${JSON.stringify(breakdown.tree)}`,
    `Component Candidates: ${JSON.stringify(breakdown.componentCandidates)}`,
    `Asset Requirements: ${JSON.stringify(breakdown.assetRequirements)}`,
    `Warnings: ${JSON.stringify(breakdown.warnings)}`,
  ];

  if (workspaceProfile) {
    parts.push(
      `Workspace: framework=${workspaceProfile.framework}, styling=${workspaceProfile.styling.join(",") || "unknown"}, componentDirs=${workspaceProfile.componentDirs.join(",") || "none"}`,
    );
  }

  if (userPrompt?.trim()) {
    parts.push(`User focus: ${userPrompt.trim()}`);
  }

  return parts.join("\n");
}

/**
 * Parses and validates AI output against known node IDs, falling back to prose summary if needed.
 */
export function parseAiSlicingResponse(
  raw: string,
  validNodeIds: Set<string>,
): AiSlicingRecommendation {
  const trimmed = raw.trim();
  const jsonMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = jsonMatch ? jsonMatch[1]!.trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate) as Record<string, unknown>;
    const summary =
      typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary.trim()
        : "AI recommendations generated.";

    const rawRecs = Array.isArray(parsed.componentRecommendations)
      ? parsed.componentRecommendations
      : [];
    const componentRecommendations: AiComponentRecommendation[] = rawRecs
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
      .map((r) => ({
        nodeId: typeof r.nodeId === "string" && validNodeIds.has(r.nodeId) ? r.nodeId : "unknown",
        recommendation: typeof r.recommendation === "string" ? r.recommendation : "",
        existingComponent:
          typeof r.existingComponent === "string" ? r.existingComponent : undefined,
      }))
      .filter((r) => r.recommendation.length > 0);

    const implementationOrder = Array.isArray(parsed.implementationOrder)
      ? parsed.implementationOrder.filter((v): v is string => typeof v === "string")
      : [];

    const responsiveNotes = Array.isArray(parsed.responsiveNotes)
      ? parsed.responsiveNotes.filter((v): v is string => typeof v === "string")
      : [];

    return {
      summary,
      componentRecommendations,
      implementationOrder,
      responsiveNotes,
    };
  } catch {
    return {
      summary: trimmed || "AI returned an empty response.",
      componentRecommendations: [],
      implementationOrder: [],
      responsiveNotes: [],
      rawText: trimmed,
    };
  }
}

/**
 * Enriches a deterministic SlicingBreakdown with optional AI recommendations.
 * AI failures never discard or corrupt the deterministic breakdown (PD-004 / PD-008).
 */
export async function enrichBreakdownWithAi(
  provider: AiSlicingProvider,
  input: AiSlicingInput,
): Promise<{ breakdown: SlicingBreakdown; ai?: AiSlicingRecommendation; error?: string }> {
  try {
    const ai = await provider.enrich(input);
    return { breakdown: input.breakdown, ai };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { breakdown: input.breakdown, error: message };
  }
}
