import { describe, expect, test } from "bun:test";
import * as path from "node:path";
import type { DesignNode, DesignPage } from "../src/domain/design/models";
import { FigcraftState } from "../src/figcraftState";
import { detectWorkspaceProfile } from "../src/workspace/awareness";

function makeNode(id: string, name: string, children: DesignNode[] = []): DesignNode {
  return {
    id,
    name,
    type: "FRAME",
    children,
  };
}

describe("FigcraftState", () => {
  test("tracks connection health and serverPath refresh", () => {
    const state = new FigcraftState();
    expect(state.connection.state).toBe("disconnected");
    expect(state.figmaPluginConnected).toBe(false);

    state.setProviderHealth(
      { state: "connected", message: "Connected" },
      ["ping", "get_current_page"],
      true,
    );
    expect(state.connection.state).toBe("connected");
    expect(state.providerTools).toEqual(["ping", "get_current_page"]);
    expect(state.figmaPluginConnected).toBe(true);

    state.refreshConnection(undefined);
    expect(state.connection.state).toBe("disconnected");
    expect(state.providerTools).toEqual([]);
    expect(state.figmaPluginConnected).toBe(false);

    state.refreshConnection("/tmp/figcraft");
    expect(state.connection.message).toContain("/tmp/figcraft");
  });

  test("indexes current page nodes and synchronizes selected node", () => {
    const state = new FigcraftState();
    const child = makeNode("1:2", "Header");
    const root = makeNode("1:1", "Home", [child]);
    const page: DesignPage = { id: "0:1", name: "Page 1", rootNodes: [root] };

    state.setCurrentPage(page);
    expect(state.designContextAvailable).toBe(true);
    expect(state.nodesById["1:1"]?.name).toBe("Home");
    expect(state.nodesById["1:2"]?.name).toBe("Header");

    state.setSelectedNode(child);
    expect(state.selectedNode?.id).toBe("1:2");
    expect(state.selection).toEqual(["1:2"]);

    state.setSelectedNode(undefined);
    expect(state.selectedNode).toBeUndefined();
    expect(state.selection).toEqual([]);

    state.setCurrentPage(undefined);
    expect(state.designContextAvailable).toBe(false);
    expect(state.nodesById).toEqual({});
  });

  test("tracks asset exports and clears AI recommendations when slicing is cleared", () => {
    const state = new FigcraftState();
    state.addAssetExport({ id: "1:3", name: "logo.svg", format: "svg", path: "public/assets/logo.svg" });
    expect(state.assetExports).toHaveLength(1);

    state.setAiRecommendations({
      summary: "Use Button component",
      componentRecommendations: [
        { nodeId: "1:3", recommendation: "Extract Button", existingComponent: "Button" },
      ],
      implementationOrder: ["1:3"],
      responsiveNotes: [],
    });
    state.setSlicingBreakdown(undefined);
    expect(state.slicingAvailable).toBe(false);
    expect(state.aiRecommendations).toBeUndefined();
  });

  test("detectWorkspaceProfile recognizes the bundled example project", () => {
    const exampleDir = path.resolve(import.meta.dir, "../examples/nextjs-tailwind-demo");
    const profile = detectWorkspaceProfile(exampleDir);
    expect(profile.framework).toBe("next.js");
    expect(profile.styling).toContain("tailwind");
    expect(profile.componentDirs).toContain("src/components");
    expect(profile.assetDirs).toContain("public/assets");
    expect(profile.tokenFiles).toContain("src/styles/tokens.css");
  });
});
