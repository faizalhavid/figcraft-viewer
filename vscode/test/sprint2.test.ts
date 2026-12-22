import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { DesignNode } from "../src/domain/design/models";
import { serializeSlicingMarkdown } from "../src/domain/slicing/markdownSerializer";
import { runDeterministicSlicing } from "../src/domain/slicing/slicingEngine";
import { generateFrameworkSnippet } from "../src/domain/suggestion/reactMapper";
import { FigcraftState } from "../src/figcraftState";
import { detectWorkspaceProfile } from "../src/workspace/awareness";

function makeTempProject(pkg: Record<string, unknown>, extraFiles: string[] = []): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "figcraft-s2-"));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify(pkg), "utf8");
  for (const rel of extraFiles) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, "", "utf8");
  }
  return dir;
}

const sampleNode: DesignNode = {
  id: "10:1",
  name: "Promo Card",
  type: "FRAME",
  layout: {
    layoutMode: "VERTICAL",
    itemSpacing: 8,
  },
  children: [
    {
      id: "10:2",
      name: "Title",
      type: "TEXT",
      characters: "Hello World",
      children: [],
    },
  ],
};

describe("Sprint 2 — Framework expansion & interactive AI review", () => {
  test("detectWorkspaceProfile detects Vue, Svelte, and CSS Modules", () => {
    const vueDir = makeTempProject(
      { dependencies: { vue: "^3.5.0" } },
      ["src/App.module.css"],
    );
    const svelteDir = makeTempProject({ devDependencies: { svelte: "^5.0.0" } });

    try {
      const vueProfile = detectWorkspaceProfile(vueDir);
      expect(vueProfile.framework).toBe("vue");
      expect(vueProfile.styling).toContain("css-modules");

      const svelteProfile = detectWorkspaceProfile(svelteDir);
      expect(svelteProfile.framework).toBe("svelte");
    } finally {
      fs.rmSync(vueDir, { recursive: true, force: true });
      fs.rmSync(svelteDir, { recursive: true, force: true });
    }
  });

  test("generateFrameworkSnippet outputs Vue SFC and Svelte markup", () => {
    const vue = generateFrameworkSnippet(sampleNode, { framework: "vue", styling: "tailwind" });
    expect(vue.code).toContain("<template>");
    expect(vue.code).toContain('<script setup lang="ts">');
    expect(vue.code).toContain("<p");

    const svelte = generateFrameworkSnippet(sampleNode, { framework: "svelte", styling: "css" });
    expect(svelte.code).toContain('<script lang="ts">');
    expect(svelte.code).toContain('style="display: flex; flex-direction: column; gap: 8px"');
  });

  test("FigcraftState tracks AI accept/dismiss decisions and Markdown includes accepted notes", () => {
    const state = new FigcraftState();
    const breakdown = runDeterministicSlicing(sampleNode);
    state.setSlicingBreakdown(breakdown);
    state.setAiRecommendations({
      summary: "Split Promo Card",
      componentRecommendations: [
        { nodeId: "10:1", recommendation: "Create PromoCard component", existingComponent: "Card" },
        { nodeId: "10:2", recommendation: "Use Heading typography" },
      ],
      implementationOrder: ["10:1", "10:2"],
      responsiveNotes: [],
    });

    state.setAiRecommendationDecision("10:1", "accepted");
    state.setAiRecommendationDecision("10:2", "dismissed");

    const accepted = state.getAcceptedAiRecommendations();
    expect(accepted).toHaveLength(1);
    expect(accepted[0]?.nodeId).toBe("10:1");

    const md = serializeSlicingMarkdown(breakdown, { acceptedAiNotes: accepted });
    expect(md).toContain("## Accepted AI Recommendations (Optional)");
    expect(md).toContain("Create PromoCard component");
    expect(md).not.toContain("Use Heading typography");
  });
});
