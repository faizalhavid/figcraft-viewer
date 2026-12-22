import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  diagnosePrerequisites,
  parseNodeMajorVersion,
  resolveServerLaunch,
} from "../src/provider/diagnostics";
import { PrerequisiteError } from "../src/provider/errors";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "figcraft-diag-"));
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

describe("provider diagnostics", () => {
  test("parses Node major versions", () => {
    expect(parseNodeMajorVersion("20.11.0")).toBe(20);
    expect(parseNodeMajorVersion("v22.1.5")).toBe(22);
    expect(parseNodeMajorVersion("18.19.0")).toBe(18);
  });

  test("rejects Node < 20", () => {
    expect(() => resolveServerLaunch("/some/path", { nodeVersion: "18.19.0" })).toThrow(
      PrerequisiteError,
    );
    const res = diagnosePrerequisites("/some/path", { nodeVersion: "18.19.0" });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("UNSUPPORTED_NODE_VERSION");
    }
  });

  test("reports missing figcraft.serverPath", () => {
    const res = diagnosePrerequisites("", { nodeVersion: "22.0.0" });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("MISSING_SERVER_PATH");
    }
  });

  test("reports nonexistent serverPath", () => {
    const res = diagnosePrerequisites("/tmp/nonexistent-figcraft-dir-xyz", {
      nodeVersion: "22.0.0",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("INVALID_SERVER_PATH");
    }
  });

  test("prefers built dist/mcp-server/index.js when present", () => {
    const dir = makeTempDir();
    const built = path.join(dir, "dist", "mcp-server", "index.js");
    fs.mkdirSync(path.dirname(built), { recursive: true });
    fs.writeFileSync(built, "// built");

    const launch = resolveServerLaunch(dir, { nodeVersion: "22.0.0", nodeExecutable: "node" });
    expect(launch.mode).toBe("built");
    expect(launch.command).toBe("node");
    expect(launch.args).toEqual([built]);
    expect(launch.cwd).toBe(dir);
  });

  test("falls back to source entrypoint when dist is absent", () => {
    const dir = makeTempDir();
    const source = path.join(dir, "packages", "figcraft-design", "src", "index.ts");
    fs.mkdirSync(path.dirname(source), { recursive: true });
    fs.writeFileSync(source, "// source");

    const launch = resolveServerLaunch(dir, { nodeVersion: "22.0.0" });
    expect(launch.mode).toBe("source");
    expect(launch.command).toBe("npx");
    expect(launch.args).toEqual(["tsx", source]);
    expect(launch.cwd).toBe(dir);
  });

  test("reports missing entrypoint when directory has neither dist nor source", () => {
    const dir = makeTempDir();
    const res = diagnosePrerequisites(dir, { nodeVersion: "22.0.0" });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("MISSING_SERVER_ENTRYPOINT");
    }
  });
});
