import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { ProviderToolAdapter } from "../src/adapter/ProviderToolAdapter";
import {
  decodeBase64Asset,
  resolveUniqueFilename,
  resolveWorkspaceDestination,
  sanitizeAssetFilename,
  writeExportedAsset,
} from "../src/domain/asset/exporter";
import type { McpClientLike, McpToolCallResult, McpToolInfo } from "../src/mcp/McpClient";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "figcraft-asset-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("asset exporter", () => {
  test("sanitizes filenames and appends extension", () => {
    expect(sanitizeAssetFilename("Hero / Icon @2x", "PNG")).toBe("Hero-Icon-2x.png");
    expect(sanitizeAssetFilename("logo.svg", "SVG")).toBe("logo.svg");
    expect(sanitizeAssetFilename("   ", "JPG")).toBe("asset.jpg");
  });

  test("enforces workspace path confinement", () => {
    const root = makeTempDir();
    expect(resolveWorkspaceDestination(root, "public/images")).toBe(
      path.join(root, "public", "images"),
    );
    expect(() => resolveWorkspaceDestination(root, "../outside")).toThrow(/outside/i);
  });

  test("decodes raw and data-url base64 payloads", () => {
    const raw = Buffer.from("hello").toString("base64");
    expect(decodeBase64Asset(raw).toString("utf8")).toBe("hello");
    expect(decodeBase64Asset(`data:image/png;base64,${raw}`).toString("utf8")).toBe("hello");
  });

  test("never overwrites silently and supports skip, rename, overwrite", async () => {
    const root = makeTempDir();
    const base64 = Buffer.from("img1").toString("base64");

    const first = await writeExportedAsset({
      workspaceRoot: root,
      destinationDir: "assets",
      nodeName: "Icon",
      format: "PNG",
      base64,
    });
    expect(first.status).toBe("written");
    expect(first.filePath).toBe(path.join(root, "assets", "Icon.png"));

    // Default without onConflict skips
    const skipped = await writeExportedAsset({
      workspaceRoot: root,
      destinationDir: "assets",
      nodeName: "Icon",
      format: "PNG",
      base64: Buffer.from("img2").toString("base64"),
    });
    expect(skipped.status).toBe("skipped");
    expect(fs.readFileSync(first.filePath!, "utf8")).toBe("img1");

    // Rename produces Icon-1.png
    const renamed = await writeExportedAsset({
      workspaceRoot: root,
      destinationDir: "assets",
      nodeName: "Icon",
      format: "PNG",
      base64: Buffer.from("img2").toString("base64"),
      onConflict: async () => "rename",
    });
    expect(renamed.status).toBe("written");
    expect(renamed.filePath).toBe(path.join(root, "assets", "Icon-1.png"));
    expect(resolveUniqueFilename(path.join(root, "assets"), "Icon.png")).toBe("Icon-2.png");

    // Overwrite replaces existing content
    const overwritten = await writeExportedAsset({
      workspaceRoot: root,
      destinationDir: "assets",
      nodeName: "Icon",
      format: "PNG",
      base64: Buffer.from("img3").toString("base64"),
      onConflict: async () => "overwrite",
    });
    expect(overwritten.status).toBe("written");
    expect(fs.readFileSync(first.filePath!, "utf8")).toBe("img3");
  });

  test("ProviderToolAdapter.exportImage parses base64 response", async () => {
    const client: McpClientLike = {
      connect: async () => {},
      disconnect: async () => {},
      listTools: async (): Promise<McpToolInfo[]> => [],
      callTool: async (): Promise<McpToolCallResult> => ({
        content: [{ type: "text", text: JSON.stringify({ base64: "YWJj" }) }],
      }),
      isConnected: () => true,
      getStderrTail: () => "",
      onClose: () => () => {},
    };

    const adapter = new ProviderToolAdapter(client);
    const res = await adapter.exportImage("1:2", "SVG", 1);
    expect(res.format).toBe("SVG");
    expect(res.base64).toBe("YWJj");
  });
});
