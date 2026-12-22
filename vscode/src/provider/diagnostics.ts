import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { PrerequisiteError } from "./errors";

export type LaunchMode = "built" | "source" | "figcraft-cli";
export type FigcraftMcpMode = "when-closed-headless" | "headless";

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
  workspaceRoot?: string;
  extraReadRoots?: string[];
  mcpMode?: FigcraftMcpMode;
}

export type DiagnosticsResult =
  | { ok: true; launch: ServerLaunchSpec }
  | { ok: false; error: PrerequisiteError };

const MIN_NODE_MAJOR = 20;
const BUILT_ENTRYPOINT = path.join("dist", "mcp-server", "index.js");
const SOURCE_ENTRYPOINT = path.join("packages", "figcraft-design", "src", "index.ts");

function resolveAutomationRoot(workspaceRoot?: string): string {
  if (workspaceRoot) {
    const resolved = path.resolve(workspaceRoot);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
      return resolved;
    }
  }
  return os.tmpdir();
}

function buildFigcraftCliArgs(options?: DiagnosticsOptions): string[] {
  const root = resolveAutomationRoot(options?.workspaceRoot);
  const readRoots = new Set<string>([root]);
  for (const extra of options?.extraReadRoots ?? []) {
    const resolved = path.resolve(extra);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
      readRoots.add(resolved);
    }
  }
  const modeArgs =
    options?.mcpMode === "headless"
      ? ["--headless"]
      : ["--when-closed", "headless"];
  const readArgs = Array.from(readRoots).flatMap((r) => ["--automation-read-root", r]);
  return [
    "mcp",
    ...modeArgs,
    ...readArgs,
    "--automation-write-root",
    root,
  ];
}

function isFigcraftCliBinary(filePath: string): boolean {
  const base = path.basename(filePath).toLowerCase();
  return base === "figcraft-cli" || base === "figcraft-cli.exe";
}

function findFigcraftCliInDir(dir: string): string | undefined {
  const candidates = [
    path.join(dir, "target", "release", "figcraft-cli"),
    path.join(dir, "target", "release", "figcraft-cli.exe"),
    path.join(dir, "target", "debug", "figcraft-cli"),
    path.join(dir, "target", "debug", "figcraft-cli.exe"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return undefined;
}

function ensureNodeVersion(options?: DiagnosticsOptions): void {
  const nodeVersion = options?.nodeVersion ?? process.versions.node;
  const major = parseNodeMajorVersion(nodeVersion);
  if (major < MIN_NODE_MAJOR) {
    throw new PrerequisiteError(
      "UNSUPPORTED_NODE_VERSION",
      `Node.js >= ${MIN_NODE_MAJOR} is required to run Node-based FigCraft MCP server (detected ${nodeVersion}).`,
    );
  }
}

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
  const trimmedPath = serverPath?.trim();
  if (!trimmedPath) {
    throw new PrerequisiteError(
      "MISSING_SERVER_PATH",
      "FigCraft server path is not configured. Set figcraft.serverPath to figcraft-cli (or your storytold/figcraft repo).",
    );
  }

  const looksLikeFigcraftCli =
    trimmedPath === "figcraft-cli" ||
    trimmedPath === "figcraft-cli.exe" ||
    isFigcraftCliBinary(trimmedPath) ||
    (fs.existsSync(path.resolve(trimmedPath)) &&
      Boolean(findFigcraftCliInDir(path.resolve(trimmedPath))));

  if (!looksLikeFigcraftCli) {
    ensureNodeVersion(options);
  }

  if (trimmedPath === "figcraft-cli" || trimmedPath === "figcraft-cli.exe") {
    const root = resolveAutomationRoot(options?.workspaceRoot);
    return {
      command: trimmedPath,
      args: buildFigcraftCliArgs(options),
      cwd: root,
      mode: "figcraft-cli",
      entrypoint: trimmedPath,
    };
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
    if (isFigcraftCliBinary(resolvedPath)) {
      const root = resolveAutomationRoot(options?.workspaceRoot);
      return {
        command: resolvedPath,
        args: buildFigcraftCliArgs(options),
        cwd: root,
        mode: "figcraft-cli",
        entrypoint: resolvedPath,
      };
    }
    ensureNodeVersion(options);
    return {
      command: nodeExecutable,
      args: [resolvedPath],
      cwd: path.dirname(resolvedPath),
      mode: "built",
      entrypoint: resolvedPath,
    };
  }

  const cliInDir = findFigcraftCliInDir(resolvedPath);
  if (cliInDir) {
    const root = resolveAutomationRoot(options?.workspaceRoot);
    return {
      command: cliInDir,
      args: buildFigcraftCliArgs(options),
      cwd: root,
      mode: "figcraft-cli",
      entrypoint: cliInDir,
    };
  }

  ensureNodeVersion(options);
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
