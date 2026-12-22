import * as fs from "node:fs";
import * as path from "node:path";

export interface WorkspaceComponent {
  name: string;
  filePath: string;
  propsSummary?: string;
}

const COMPONENT_EXTS = new Set([".tsx", ".jsx", ".vue", ".svelte", ".dart", ".swift", ".kt"]);

function extractComponentInfo(relPath: string, content: string): WorkspaceComponent {
  const baseName = path.basename(relPath, path.extname(relPath));
  const exportMatch =
    content.match(/export\s+(?:default\s+)?(?:function|const|class)\s+([A-Z][A-Za-z0-9_]*)/) ??
    content.match(/class\s+([A-Z][A-Za-z0-9_]*)\s+extends\s+(?:Stateless|Stateful)Widget/) ??
    content.match(/struct\s+([A-Z][A-Za-z0-9_]*)\s*:\s*View/) ??
    content.match(/@Composable[\s\S]{0,40}?fun\s+([A-Z][A-Za-z0-9_]*)/);

  const propsMatch = content.match(/interface\s+[A-Z][A-Za-z0-9_]*Props\s*\{([^}]{1,200})\}/);
  const propsSummary = propsMatch
    ? propsMatch[1]
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120)
    : undefined;

  return {
    name: exportMatch?.[1] ?? baseName,
    filePath: relPath,
    propsSummary,
  };
}

/**
 * Scans workspace component directories (read-only, no `vscode` imports)
 * to discover reusable components for AI prompt packs.
 */
export function scanWorkspaceComponents(
  rootDir: string,
  componentDirs: string[],
  maxFiles = 50,
): WorkspaceComponent[] {
  const results: WorkspaceComponent[] = [];
  const seen = new Set<string>();

  const walk = (absDir: string, depth: number): void => {
    if (depth > 3 || results.length >= maxFiles) {
      return;
    }
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const full = path.join(absDir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.isFile() && COMPONENT_EXTS.has(path.extname(entry.name))) {
        const rel = path.relative(rootDir, full).replace(/\\/g, "/");
        if (seen.has(rel)) continue;
        seen.add(rel);
        try {
          const content = fs.readFileSync(full, "utf8");
          results.push(extractComponentInfo(rel, content));
        } catch {
          results.push({ name: path.basename(rel, path.extname(rel)), filePath: rel });
        }
      }
    }
  };

  for (const dir of componentDirs) {
    walk(path.join(rootDir, dir), 0);
  }
  return results;
}
