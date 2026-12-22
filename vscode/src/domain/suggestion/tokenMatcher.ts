import * as fs from "node:fs";
import * as path from "node:path";
import type { DesignNode } from "../design/models";

export interface WorkspaceToken {
  name: string;
  value: string;
  cssVar: string;
  sourceFile: string;
}

export interface TokenMatch {
  tokenName: string;
  cssVar: string;
  value: string;
  sourceFile: string;
  matchedOn: string;
}

function normalizeColor(value: string): string {
  return value.trim().toLowerCase();
}

function flattenJsonTokens(
  obj: Record<string, unknown>,
  prefix: string[],
  sourceFile: string,
  out: WorkspaceToken[],
): void {
  for (const [key, val] of Object.entries(obj)) {
    const nextPath = [...prefix, key];
    if (typeof val === "string" || typeof val === "number") {
      const name = nextPath.join("-");
      out.push({
        name,
        value: String(val),
        cssVar: `--${name}`,
        sourceFile,
      });
    } else if (val && typeof val === "object" && !Array.isArray(val)) {
      const rec = val as Record<string, unknown>;
      if (typeof rec.value === "string" || typeof rec.value === "number") {
        const name = nextPath.join("-");
        out.push({
          name,
          value: String(rec.value),
          cssVar: `--${name}`,
          sourceFile,
        });
      } else {
        flattenJsonTokens(rec, nextPath, sourceFile, out);
      }
    }
  }
}

/**
 * Parses CSS custom properties (--token: value) and JSON token files
 * from detected workspace token files. Pure filesystem read (no `vscode` imports).
 */
export function parseWorkspaceTokens(
  rootDir: string,
  tokenFiles: string[],
): WorkspaceToken[] {
  const tokens: WorkspaceToken[] = [];
  for (const rel of tokenFiles) {
    const full = path.join(rootDir, rel);
    let raw: string;
    try {
      raw = fs.readFileSync(full, "utf8");
    } catch {
      continue;
    }

    if (rel.endsWith(".css")) {
      const regex = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;}\n]+)\s*;/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(raw)) !== null) {
        const cssVar = match[1];
        const value = match[2].trim();
        tokens.push({
          name: cssVar.replace(/^--/, ""),
          value,
          cssVar,
          sourceFile: rel,
        });
      }
    } else if (rel.endsWith(".json")) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          flattenJsonTokens(parsed as Record<string, unknown>, [], rel, tokens);
        }
      } catch {
        // Ignore malformed JSON token files
      }
    }
  }
  return tokens;
}

/**
 * Matches a DesignNode's colors, corner radius, and spacing against workspace tokens.
 */
export function matchNodeToTokens(
  node: DesignNode,
  tokens: WorkspaceToken[],
): TokenMatch[] {
  if (tokens.length === 0) {
    return [];
  }

  const byNormalizedValue = new Map<string, WorkspaceToken[]>();
  for (const tok of tokens) {
    const key = normalizeColor(tok.value);
    const list = byNormalizedValue.get(key) ?? [];
    list.push(tok);
    byNormalizedValue.set(key, list);
  }

  const matches: TokenMatch[] = [];
  const seen = new Set<string>();
  const addMatches = (val: string | undefined, matchedOn: string): void => {
    if (!val) {
      return;
    }
    const found = byNormalizedValue.get(normalizeColor(val));
    if (!found) {
      return;
    }
    for (const tok of found) {
      const dedupeKey = `${matchedOn}:${tok.cssVar}`;
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        matches.push({
          tokenName: tok.name,
          cssVar: tok.cssVar,
          value: tok.value,
          sourceFile: tok.sourceFile,
          matchedOn,
        });
      }
    }
  };

  for (const fill of node.fills ?? []) {
    if (fill.visible !== false && fill.color?.hex) {
      addMatches(fill.color.hex, "fill");
    }
  }
  for (const stroke of node.strokes ?? []) {
    if (stroke.visible !== false && stroke.color?.hex) {
      addMatches(stroke.color.hex, "stroke");
    }
  }
  if (node.cornerRadius !== undefined) {
    addMatches(`${node.cornerRadius}px`, "cornerRadius");
  }
  if (node.layout?.itemSpacing !== undefined) {
    addMatches(`${node.layout.itemSpacing}px`, "itemSpacing");
  }

  return matches;
}
