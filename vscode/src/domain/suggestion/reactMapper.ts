import type { DetectedFramework } from "../../workspace/awareness";
import type { DesignNode } from "../design/models";
import { generateCssSuggestion } from "./cssMapper";
import { generateMobileSnippet } from "./mobileMapper";
import { generateTailwindSuggestion } from "./tailwindMapper";

export interface ReactSnippetOptions {
  framework?: DetectedFramework;
  styling?: "tailwind" | "css";
}

export interface ReactSnippet {
  componentName: string;
  code: string;
  unsupported: string[];
}

export function toPascalCase(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const joined = words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");
  if (!joined || /^\d/.test(joined)) {
    return `Figcraft${joined || "Component"}`;
  }
  return joined;
}

function escapeHtmlText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeJsxText(text: string): string {
  return text.replace(/\{/g, "&#123;").replace(/\}/g, "&#125;");
}

function toInlineCssString(properties: Record<string, string>): string {
  return Object.entries(properties)
    .map(([k, v]) => `${k}: ${v}`)
    .join("; ");
}

function renderHtmlNode(
  node: DesignNode,
  styling: "tailwind" | "css",
  unsupportedSet: Set<string>,
  depth = 2,
): string {
  const indent = " ".repeat(depth);
  const tw = generateTailwindSuggestion(node);
  const css = generateCssSuggestion(node);
  for (const u of css.unsupported) {
    unsupportedSet.add(`${node.name}: ${u}`);
  }

  const inlineCss = toInlineCssString(css.properties);
  const attr =
    styling === "tailwind" && tw.classString
      ? ` class="${tw.classString}"`
      : styling === "css" && inlineCss
        ? ` style="${inlineCss}"`
        : "";

  if (node.type === "TEXT") {
    const content = escapeHtmlText(node.characters ?? node.name);
    return `${indent}<p${attr}>${content}</p>`;
  }

  const hasImageFill = node.fills?.some((f) => f.type === "IMAGE" && f.visible !== false);
  if (hasImageFill || node.type === "VECTOR") {
    return `${indent}<img src="" alt="${node.name.replace(/"/g, "&quot;")}"${attr} />`;
  }

  if (node.children.length === 0) {
    return `${indent}<div${attr}></div>`;
  }

  const childrenHtml = node.children
    .map((child) => renderHtmlNode(child, styling, unsupportedSet, depth + 2))
    .join("\n");

  return `${indent}<div${attr}>\n${childrenHtml}\n${indent}</div>`;
}

function renderJsxNode(
  node: DesignNode,
  styling: "tailwind" | "css",
  unsupportedSet: Set<string>,
  depth = 2,
): string {
  const indent = " ".repeat(depth);
  const tw = generateTailwindSuggestion(node);
  const css = generateCssSuggestion(node);
  for (const u of css.unsupported) {
    unsupportedSet.add(`${node.name}: ${u}`);
  }

  const attr =
    styling === "tailwind" && tw.classString
      ? ` className="${tw.classString}"`
      : styling === "css" && Object.keys(css.properties).length > 0
        ? ` style={${JSON.stringify(css.properties)}}`
        : "";

  if (node.type === "TEXT") {
    const content = escapeJsxText(node.characters ?? node.name);
    const size = node.typography?.fontSize ?? 14;
    const tag = size >= 28 ? "h1" : size >= 20 ? "h2" : "p";
    return `${indent}<${tag}${attr}>${content}</${tag}>`;
  }

  const hasImageFill = node.fills?.some((f) => f.type === "IMAGE" && f.visible !== false);
  if (hasImageFill || node.type === "VECTOR") {
    return `${indent}<img src="" alt="${node.name.replace(/"/g, "&quot;")}"${attr} />`;
  }

  const isButton = /\b(button|btn|cta|submit)\b/i.test(node.name);
  const tag = isButton ? "button" : "div";
  const extraAttr = isButton ? ' type="button"' : "";

  if (node.children.length === 0) {
    return `${indent}<${tag}${extraAttr}${attr} />`;
  }

  const childrenJsx = node.children
    .map((child) => renderJsxNode(child, styling, unsupportedSet, depth + 2))
    .join("\n");

  return `${indent}<${tag}${extraAttr}${attr}>\n${childrenJsx}\n${indent}</${tag}>`;
}

/**
 * Generates a reviewable React/Next.js JSX component snippet from a DesignNode.
 * Does not modify any workspace files.
 */
export function generateReactSnippet(
  node: DesignNode,
  options?: ReactSnippetOptions,
): ReactSnippet {
  const componentName = toPascalCase(node.name);
  const styling = options?.styling ?? "tailwind";
  const unsupportedSet = new Set<string>();
  const jsxBody = renderJsxNode(node, styling, unsupportedSet, 4);
  const unsupported = Array.from(unsupportedSet);

  const lines: string[] = [];
  if (options?.framework === "next.js") {
    lines.push(`// Next.js component suggestion for "${node.name}" (node: ${node.id})`);
  } else {
    lines.push(`// React component suggestion for "${node.name}" (node: ${node.id})`);
  }
  if (unsupported.length > 0) {
    lines.push(`// Unsupported properties: ${unsupported.join("; ")}`);
  }
  lines.push(`export function ${componentName}() {`);
  lines.push("  return (");
  lines.push(jsxBody);
  lines.push("  );");
  lines.push("}");

  return {
    componentName,
    code: lines.join("\n"),
    unsupported,
  };
}

/**
 * Generates a reviewable component snippet for React, Next.js, Vue, or Svelte.
 * Does not modify any workspace files.
 */
export function generateFrameworkSnippet(
  node: DesignNode,
  options?: ReactSnippetOptions,
): ReactSnippet {
  const framework = options?.framework ?? "react";
  if (
    framework === "react-native" ||
    framework === "flutter" ||
    framework === "swiftui" ||
    framework === "jetpack-compose"
  ) {
    const mobile = generateMobileSnippet(node, {
      target: framework,
      nativewind: options?.styling === "tailwind",
    });
    return {
      componentName: mobile.componentName,
      code: mobile.code,
      unsupported: mobile.unsupported,
    };
  }
  if (framework !== "vue" && framework !== "svelte") {
    return generateReactSnippet(node, options);
  }

  const componentName = toPascalCase(node.name);
  const styling = options?.styling ?? "tailwind";
  const unsupportedSet = new Set<string>();
  const body = renderHtmlNode(node, styling, unsupportedSet, 2);
  const unsupported = Array.from(unsupportedSet);
  const commentLine = `<!-- ${framework === "vue" ? "Vue" : "Svelte"} component suggestion for "${node.name}" (node: ${node.id}) -->`;

  const lines: string[] = [commentLine];
  if (unsupported.length > 0) {
    lines.push(`<!-- Unsupported properties: ${unsupported.join("; ")} -->`);
  }

  if (framework === "vue") {
    lines.push("<template>");
    lines.push(body);
    lines.push("</template>");
    lines.push("");
    lines.push('<script setup lang="ts">');
    lines.push(`// ${componentName}`);
    lines.push("</script>");
  } else {
    lines.push('<script lang="ts">');
    lines.push(`  // ${componentName}`);
    lines.push("</script>");
    lines.push("");
    lines.push(body);
  }

  return {
    componentName,
    code: lines.join("\n"),
    unsupported,
  };
}
