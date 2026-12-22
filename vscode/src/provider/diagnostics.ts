import * as fs from "node:fs";
import * as path from "node:path";
import { PrerequisiteError } from "./errors";

export type LaunchMode = "built" | "source";

export interface ServerLaunchSpec {
  command: string;
  args: string[];
  cwd: string;
  mode: LaunchMode;
  entrypoint: string;
}

export interface DiagnosticsOptions {
  nodeVersion?: string;
  nodeExecutable?: string;
}

export type DiagnosticsResult =
  | { ok: true; launch: ServerLaunchSpec }
  | { ok: false; error: PrerequisiteError };

const MIN_NODE_MAJOR = 20;
const BUILT_ENTRYPOINT = path.join("dist", "mcp-server", "index.js");
const SOURCE_ENTRYPOINT = path.join("packages", "figcraft-design", "src", "index.ts");

/**
 * Parses the major version number from a Node version string (e.g. "20.11.0" or "v22.1.0").
 */
export function parseNodeMajorVersion(version: string): number {
  const cleaned = version.trim().replace(/^v/, "");
  const majorStr = cleaned.split(".")[0] ?? "";
  const major = Number.parseInt(majorStr, 10);
  return Number.isNaN(major) ? 0 : major;
}

/**
 * Resolves the local FigCraft MCP server launch specification and validates prerequisites.
 * Throws PrerequisiteError with an actionable message if any prerequisite is missing.
 */
export function resolveServerLaunch(
  serverPath: string | undefined,
  options?: DiagnosticsOptions,
): ServerLaunchSpec {
  const nodeVersion = options?.nodeVersion ?? process.versions.node;
  const major = parseNodeMajorVersion(nodeVersion);
  if (major < MIN_NODE_MAJOR) {
    throw new PrerequisiteError(
      "UNSUPPORTED_NODE_VERSION",
      `Node.js >= ${MIN_NODE_MAJOR} is required to run FigCraft MCP server (detected ${nodeVersion}).`,
    );
  }

  const trimmedPath = serverPath?.trim();
  if (!trimmedPath) {
    throw new PrerequisiteError(
      "MISSING_SERVER_PATH",
      "FigCraft server path is not configured. Set figcraft.serverPath to a local FigCraft clone (git clone https://github.com/DivikWu/figcraft && npm install && npm run build).",
    );
  }

  const resolvedPath = path.resolve(trimmedPath);
  if (!fs.existsSync(resolvedPath)) {
    throw new PrerequisiteError(
      "INVALID_SERVER_PATH",
      `Configured figcraft.serverPath does not exist: ${resolvedPath}`,
    );
  }

  const nodeExecutable = options?.nodeExecutable ?? "node";
  const stat = fs.statSync(resolvedPath);

  if (stat.isFile()) {
    return {
      command: nodeExecutable,
      args: [resolvedPath],
      cwd: path.dirname(resolvedPath),
      mode: "built",
      entrypoint: resolvedPath,
    };
  }

  const builtEntry = path.join(resolvedPath, BUILT_ENTRYPOINT);
  if (fs.existsSync(builtEntry) && fs.statSync(builtEntry).isFile()) {
    return {
      command: nodeExecutable,
      args: [builtEntry],
      cwd: resolvedPath,
      mode: "built",
      entrypoint: builtEntry,
    };
  }

  const sourceEntry = path.join(resolvedPath, SOURCE_ENTRYPOINT);
  if (fs.existsSync(sourceEntry) && fs.statSync(sourceEntry).isFile()) {
    return {
      command: "npx",
      args: ["tsx", sourceEntry],
      cwd: resolvedPath,
      mode: "source",
      entrypoint: sourceEntry,
    };
  }

  throw new PrerequisiteError(
    "MISSING_SERVER_ENTRYPOINT",
    `No FigCraft MCP server entrypoint found in ${resolvedPath}. Expected ${BUILT_ENTRYPOINT} (run "npm run build" in your FigCraft clone) or ${SOURCE_ENTRYPOINT}.`,
  );
}

/**
 * Non-throwing prerequisite check for UI and connection diagnostics.
 */
export function diagnosePrerequisites(
  serverPath: string | undefined,
  options?: DiagnosticsOptions,
): DiagnosticsResult {
  try {
    const launch = resolveServerLaunch(serverPath, options);
    return { ok: true, launch };
  } catch (err) {
    if (err instanceof PrerequisiteError) {
      return { ok: false, error: err };
    }
    throw err;
  }
}
