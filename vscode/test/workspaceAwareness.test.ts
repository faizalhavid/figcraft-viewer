import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { detectWorkspaceProfile } from "../src/workspace/awareness";

const tempDirs: string[] = [];

function makeTempWorkspace(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "figcraft-ws-"));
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

describe("workspace awareness", () => {
  test("detects Next.js, Tailwind, component/asset dirs, and token files", () => {
    const dir = makeTempWorkspace();
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({
        dependencies: { next: "^15.0.0", react: "^19.0.0" },
        devDependencies: { tailwindcss: "^4.0.0" },
      }),
    );
    fs.mkdirSync(path.join(dir, "src", "components"), { recursive: true });
    fs.mkdirSync(path.join(dir, "public"), { recursive: true });
    fs.writeFileSync(path.join(dir, "tokens.json"), "{}");

    const profile = detectWorkspaceProfile(dir);
    expect(profile.framework).toBe("next.js");
    expect(profile.frameworkEvidence.length).toBeGreaterThan(0);
    expect(profile.styling).toContain("tailwind");
    expect(profile.componentDirs).toContain("src/components");
    expect(profile.assetDirs).toContain("public");
    expect(profile.tokenFiles).toContain("tokens.json");
  });

  test("detects React without Next.js", () => {
    const dir = makeTempWorkspace();
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ dependencies: { react: "^18.3.0" } }),
    );

    const profile = detectWorkspaceProfile(dir);
    expect(profile.framework).toBe("react");
  });

  test("handles empty workspace without crashing", () => {
    const dir = makeTempWorkspace();
    const profile = detectWorkspaceProfile(dir);
    expect(profile.framework).toBe("unknown");
    expect(profile.styling).toEqual([]);
    expect(profile.componentDirs).toEqual([]);
    expect(profile.assetDirs).toEqual([]);
    expect(profile.tokenFiles).toEqual([]);
  });
});
