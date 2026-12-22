import { describe, expect, test } from "bun:test";
import { OpenAiCompatibleProvider } from "../src/ai/OpenAiCompatibleProvider";
import {
  buildAiSlicingPrompt,
  collectBreakdownNodeIds,
  enrichBreakdownWithAi,
  parseAiSlicingResponse,
  type AiSlicingProvider,
} from "../src/domain/slicing/aiSlicing";
import { runDeterministicSlicing } from "../src/domain/slicing/slicingEngine";

const breakdown = runDeterministicSlicing({
  id: "1:1",
  name: "Navbar",
  type: "FRAME",
  layout: { layoutMode: "HORIZONTAL", itemSpacing: 16 },
  childIds: ["1:2"],
  children: [
    {
      id: "1:2",
      name: "Logo",
      type: "VECTOR",
      children: [],
      childIds: [],
    },
  ],
});

describe("AI-assisted slicing (general provider)", () => {
  test("builds prompt including breakdown and workspace context", () => {
    const prompt = buildAiSlicingPrompt({
      breakdown,
      workspaceProfile: {
        rootDir: "/app",
        framework: "next.js",
        frameworkEvidence: ["package.json: next@15"],
        styling: ["tailwind"],
        componentDirs: ["src/components"],
        assetDirs: ["public"],
        tokenFiles: [],
      },
      userPrompt: "Focus on accessibility",
    });

    expect(prompt).toContain("Navbar (1:1)");
    expect(prompt).toContain("framework=next.js");
    expect(prompt).toContain("Focus on accessibility");
  });

  test("parses structured JSON and filters unknown node IDs", () => {
    const validIds = collectBreakdownNodeIds(breakdown.tree);
    const parsed = parseAiSlicingResponse(
      '```json\n{"summary":"Use flex row","componentRecommendations":[{"nodeId":"1:2","recommendation":"Extract Logo","existingComponent":"BrandLogo"},{"nodeId":"99:99","recommendation":"Ghost"}],"implementationOrder":["Build Navbar"],"responsiveNotes":["Collapse on mobile"]}\n```',
      validIds,
    );

    expect(parsed.summary).toBe("Use flex row");
    expect(parsed.componentRecommendations[0]?.nodeId).toBe("1:2");
    expect(parsed.componentRecommendations[0]?.existingComponent).toBe("BrandLogo");
    expect(parsed.componentRecommendations[1]?.nodeId).toBe("unknown");
    expect(parsed.implementationOrder).toEqual(["Build Navbar"]);
    expect(parsed.responsiveNotes).toEqual(["Collapse on mobile"]);
  });

  test("falls back gracefully when AI returns prose or fails", async () => {
    const validIds = collectBreakdownNodeIds(breakdown.tree);
    const prose = parseAiSlicingResponse("Use a semantic <nav> element.", validIds);
    expect(prose.summary).toBe("Use a semantic <nav> element.");

    const failingProvider: AiSlicingProvider = {
      id: "failing",
      name: "Failing Provider",
      enrich: async () => {
        throw new Error("Network timeout");
      },
    };

    const outcome = await enrichBreakdownWithAi(failingProvider, { breakdown });
    expect(outcome.breakdown).toBe(breakdown);
    expect(outcome.ai).toBeUndefined();
    expect(outcome.error).toBe("Network timeout");
  });

  test("OpenAiCompatibleProvider calls endpoint and parses response", async () => {
    let capturedAuth = "";
    const provider = new OpenAiCompatibleProvider({
      endpoint: "https://example.invalid/v1/chat/completions",
      model: "gpt-4o-mini",
      apiKey: "secret-123",
      fetchImpl: (async (_url, init) => {
        capturedAuth = (init?.headers as Record<string, string>)?.Authorization ?? "";
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    summary: "Use <header> + <nav>",
                    componentRecommendations: [],
                    implementationOrder: ["Navbar"],
                    responsiveNotes: [],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as typeof fetch,
    });

    const rec = await provider.enrich({ breakdown });
    expect(capturedAuth).toBe("Bearer secret-123");
    expect(rec.summary).toBe("Use <header> + <nav>");
  });
});
