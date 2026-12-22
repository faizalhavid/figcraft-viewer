import * as fs from "node:fs";
import * as path from "node:path";

export type AssetFormat = "PNG" | "JPG" | "SVG" | "PDF";
export type ConflictResolution = "skip" | "rename" | "overwrite";

export interface ExportAssetParams {
  workspaceRoot: string;
  destinationDir: string;
  nodeName: string;
  format: AssetFormat;
  base64: string;
  onConflict?: (existingPath: string) => Promise<ConflictResolution>;
}

export interface ExportAssetOutcome {
  status: "written" | "skipped";
  filePath?: string;
}

const FORMAT_EXT: Record<AssetFormat, string> = {
  PNG: "png",
  JPG: "jpg",
  SVG: "svg",
  PDF: "pdf",
};

/**
 * Sanitizes a Figma node name into a safe filename with the format extension.
 */
export function sanitizeAssetFilename(nodeName: string, format: AssetFormat): string {
  const base = nodeName
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  const safeBase = base || "asset";
  const ext = FORMAT_EXT[format];
  const lower = safeBase.toLowerCase();
  if (lower.endsWith(`.${ext}`)) {
    return safeBase;
  }
  return `${safeBase}.${ext}`;
}

/**
 * Resolves a destination directory inside workspaceRoot and rejects path traversal.
 */
export function resolveWorkspaceDestination(workspaceRoot: string, destinationDir: string): string {
  const root = path.resolve(workspaceRoot);
  const candidate = path.isAbsolute(destinationDir)
    ? path.resolve(destinationDir)
    : path.resolve(root, destinationDir || ".");

  const relative = path.relative(root, candidate);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Destination path "${destinationDir}" is outside the active workspace.`);
  }
  return candidate;
}

/**
 * Generates a non-conflicting filename inside dir (e.g. icon-1.png).
 */
export function resolveUniqueFilename(dir: string, filename: string): string {
  const ext = path.extname(filename);
  const stem = ext ? filename.slice(0, -ext.length) : filename;
  let counter = 1;
  let candidate = `${stem}-${counter}${ext}`;
  while (fs.existsSync(path.join(dir, candidate))) {
    counter += 1;
    candidate = `${stem}-${counter}${ext}`;
  }
  return candidate;
}

/**
 * Decodes a base64 payload (with optional data URL prefix) into a Buffer.
 */
export function decodeBase64Asset(base64: string): Buffer {
  const trimmed = base64.trim();
  const commaIdx = trimmed.indexOf(",");
  const raw = trimmed.startsWith("data:") && commaIdx !== -1 ? trimmed.slice(commaIdx + 1) : trimmed;
  if (!raw) {
    throw new Error("Empty base64 asset payload.");
  }
  return Buffer.from(raw, "base64");
}

/**
 * Writes an exported asset inside the workspace with conflict handling.
 * Never overwrites existing files without explicit "overwrite" resolution.
 */
export async function writeExportedAsset(params: ExportAssetParams): Promise<ExportAssetOutcome> {
  const destDir = resolveWorkspaceDestination(params.workspaceRoot, params.destinationDir);
  const buffer = decodeBase64Asset(params.base64);
  fs.mkdirSync(destDir, { recursive: true });

  let filename = sanitizeAssetFilename(params.nodeName, params.format);
  let targetPath = path.join(destDir, filename);

  if (fs.existsSync(targetPath)) {
    const resolution = params.onConflict ? await params.onConflict(targetPath) : "skip";
    if (resolution === "skip") {
      return { status: "skipped" };
    }
    if (resolution === "rename") {
      filename = resolveUniqueFilename(destDir, filename);
      targetPath = path.join(destDir, filename);
    }
  }

  fs.writeFileSync(targetPath, buffer);
  return { status: "written", filePath: targetPath };
}
