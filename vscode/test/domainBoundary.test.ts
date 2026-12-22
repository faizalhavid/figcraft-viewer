import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

function collectTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      results.push(full);
    }
  }
  return results;
}

describe("PD-001 / PD-007 domain boundary", () => {
  test("pure domain, provider, mcp, and adapter modules do not import vscode", () => {
    const pureDirs = [
      path.resolve("src/domain"),
      path.resolve("src/provider"),
      path.resolve("src/mcp"),
      path.resolve("src/adapter"),
    ];
    const pureFiles = [
      ...pureDirs.flatMap((d) => collectTsFiles(d)),
      path.resolve("src/figcraftState.ts"),
      path.resolve("src/workspace/awareness.ts"),
      path.resolve("src/ai/OpenAiCompatibleProvider.ts"),
      path.resolve("src/views/previewHtml.ts"),
    ];

    expect(pureFiles.length).toBeGreaterThan(0);

    for (const file of pureFiles) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toMatch(/from\s+["']vscode["']/);
      expect(content).not.toMatch(/require\(["']vscode["']\)/);
    }
  });
});
