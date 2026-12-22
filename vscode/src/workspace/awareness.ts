import * as fs from "node:fs";
import * as path from "node:path";

export type DetectedFramework =
  | "next.js"
  | "react"
  | "vue"
  | "svelte"
  | "react-native"
  | "flutter"
  | "swiftui"
  | "jetpack-compose"
  | "unknown";

export interface WorkspaceProfile {
  rootDir: string;
  framework: DetectedFramework;
  frameworkEvidence: string[];
  styling: string[];
  componentDirs: string[];
  assetDirs: string[];
  tokenFiles: string[];
}

const CANDIDATE_COMPONENT_DIRS = [
  "src/components",
  "components",
  "app/components",
  "src/ui",
  "src/app/components",
];

const CANDIDATE_ASSET_DIRS = [
  "public",
  "public/images",
  "public/assets",
  "src/assets",
  "assets",
  "static",
];

const CANDIDATE_TOKEN_FILES = [
  "tokens.json",
  "design-tokens.json",
  "src/tokens.json",
  "src/styles/tokens.json",
  "src/styles/tokens.css",
  "styles/tokens.css",
  "tailwind.config.js",
  "tailwind.config.ts",
  "tailwind.config.mjs",
  "tailwind.config.cjs",
];

const NEXT_CONFIG_FILES = [
  "next.config.js",
  "next.config.mjs",
  "next.config.ts",
  "next.config.cjs",
];

function safeReadText(filePath: string): string | undefined {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return undefined;
  }
}

function hasXcodeProj(rootDir: string): boolean {
  try {
    return fs.readdirSync(rootDir).some((entry) => entry.endsWith(".xcodeproj"));
  } catch {
    return false;
  }
}

function safeReadJson(filePath: string): Record<string, unknown> | undefined {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function existsDir(rootDir: string, relPath: string): boolean {
  try {
    const full = path.join(rootDir, relPath);
    return fs.existsSync(full) && fs.statSync(full).isDirectory();
  } catch {
    return false;
  }
}

function existsFile(rootDir: string, relPath: string): boolean {
  try {
    const full = path.join(rootDir, relPath);
    return fs.existsSync(full) && fs.statSync(full).isFile();
  } catch {
    return false;
  }
}

/**
 * Inspects a local workspace directory (read-only) to detect framework,
 * styling approach, component/asset directories, and token files.
 */
export function detectWorkspaceProfile(rootDir: string): WorkspaceProfile {
  const pkg = safeReadJson(path.join(rootDir, "package.json"));
  const deps: Record<string, unknown> = {
    ...((pkg?.dependencies as Record<string, unknown>) ?? {}),
    ...((pkg?.devDependencies as Record<string, unknown>) ?? {}),
  };

  const frameworkEvidence: string[] = [];
  let framework: DetectedFramework = "unknown";

  if (typeof deps.next === "string") {
    framework = "next.js";
    frameworkEvidence.push(`package.json: next@${deps.next}`);
  }
  for (const cfg of NEXT_CONFIG_FILES) {
    if (existsFile(rootDir, cfg)) {
      framework = "next.js";
      frameworkEvidence.push(`config: ${cfg}`);
    }
  }
  if (
    framework === "unknown" &&
    (typeof deps["react-native"] === "string" || typeof deps.expo === "string")
  ) {
    framework = "react-native";
    if (typeof deps["react-native"] === "string") {
      frameworkEvidence.push(`package.json: react-native@${deps["react-native"]}`);
    }
    if (typeof deps.expo === "string") {
      frameworkEvidence.push(`package.json: expo@${deps.expo}`);
    }
  }
  if (framework === "unknown" && typeof deps.react === "string") {
    framework = "react";
    frameworkEvidence.push(`package.json: react@${deps.react}`);
  }
  if (framework === "unknown" && (typeof deps.vue === "string" || typeof deps.nuxt === "string")) {
    framework = "vue";
    if (typeof deps.vue === "string") {
      frameworkEvidence.push(`package.json: vue@${deps.vue}`);
    }
    if (typeof deps.nuxt === "string") {
      frameworkEvidence.push(`package.json: nuxt@${deps.nuxt}`);
    }
  }
  if (
    framework === "unknown" &&
    (typeof deps.svelte === "string" || typeof deps["@sveltejs/kit"] === "string")
  ) {
    framework = "svelte";
    if (typeof deps.svelte === "string") {
      frameworkEvidence.push(`package.json: svelte@${deps.svelte}`);
    }
    if (typeof deps["@sveltejs/kit"] === "string") {
      frameworkEvidence.push(`package.json: @sveltejs/kit@${deps["@sveltejs/kit"]}`);
    }
  }

  if (framework === "unknown") {
    const pubspec = safeReadText(path.join(rootDir, "pubspec.yaml"));
    if (pubspec && /flutter\s*:/i.test(pubspec)) {
      framework = "flutter";
      frameworkEvidence.push("pubspec.yaml: flutter");
    }
  }
  if (framework === "unknown") {
    if (existsFile(rootDir, "Package.swift") || hasXcodeProj(rootDir)) {
      framework = "swiftui";
      frameworkEvidence.push(existsFile(rootDir, "Package.swift") ? "Package.swift" : "*.xcodeproj");
    }
  }
  if (framework === "unknown") {
    const gradle =
      safeReadText(path.join(rootDir, "app/build.gradle.kts")) ??
      safeReadText(path.join(rootDir, "app/build.gradle")) ??
      safeReadText(path.join(rootDir, "build.gradle.kts")) ??
      safeReadText(path.join(rootDir, "build.gradle"));
    if (gradle && /compose/i.test(gradle)) {
      framework = "jetpack-compose";
      frameworkEvidence.push("build.gradle: compose");
    }
  }

  const styling: string[] = [];
  if (typeof deps.nativewind === "string") {
    styling.push("nativewind");
  }
  if (
    typeof deps.tailwindcss === "string" ||
    existsFile(rootDir, "tailwind.config.js") ||
    existsFile(rootDir, "tailwind.config.ts") ||
    existsFile(rootDir, "tailwind.config.mjs")
  ) {
    styling.push("tailwind");
  }
  if (typeof deps["styled-components"] === "string") {
    styling.push("styled-components");
  }
  if (typeof deps["@emotion/react"] === "string" || typeof deps["@emotion/styled"] === "string") {
    styling.push("emotion");
  }
  if (typeof deps.sass === "string" || typeof deps["node-sass"] === "string") {
    styling.push("scss");
  }
  if (
    existsFile(rootDir, "src/styles/app.module.css") ||
    existsFile(rootDir, "src/App.module.css") ||
    existsFile(rootDir, "styles/Home.module.css")
  ) {
    styling.push("css-modules");
  }

  const componentDirs = CANDIDATE_COMPONENT_DIRS.filter((d) => existsDir(rootDir, d));
  const assetDirs = CANDIDATE_ASSET_DIRS.filter((d) => existsDir(rootDir, d));
  const tokenFiles = CANDIDATE_TOKEN_FILES.filter((f) => existsFile(rootDir, f));

  return {
    rootDir,
    framework,
    frameworkEvidence,
    styling,
    componentDirs,
    assetDirs,
    tokenFiles,
  };
}
