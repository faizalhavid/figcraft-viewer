import type { DesignNode } from "../design/models";
import { generateTailwindSuggestion } from "./tailwindMapper";

export type MobileTarget = "react-native" | "flutter" | "swiftui" | "jetpack-compose";

export interface MobileSnippetOptions {
  target: MobileTarget;
  nativewind?: boolean;
}

export interface MobileSnippet {
  target: MobileTarget;
  componentName: string;
  fileExtension: "tsx" | "dart" | "swift" | "kt";
  code: string;
  unsupported: string[];
}

function toPascalCase(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const joined = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
  if (!joined || /^\d/.test(joined)) {
    return `Figcraft${joined || "View"}`;
  }
  return joined;
}

function toCamelCase(name: string): string {
  const pascal = toPascalCase(name);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

function getSolidFillHex(node: DesignNode): string | undefined {
  const fill = node.fills?.find((f) => f.visible !== false && f.type === "SOLID");
  return fill?.color?.hex;
}

function getSolidStroke(node: DesignNode): { weight: number; hex: string } | undefined {
  const stroke = node.strokes?.find((s) => s.visible !== false && s.color?.hex);
  if (!stroke?.color?.hex) return undefined;
  return { weight: stroke.weight ?? 1, hex: stroke.color.hex };
}

function hexToDartColor(hex: string): string {
  const clean = hex.replace(/^#/, "");
  if (clean.length === 8) {
    return `Color(0x${clean.slice(6, 8)}${clean.slice(0, 6)})`;
  }
  return `Color(0xFF${clean.slice(0, 6)})`;
}

function hexToKotlinColor(hex: string): string {
  const clean = hex.replace(/^#/, "");
  if (clean.length === 8) {
    return `Color(0x${clean.slice(6, 8)}${clean.slice(0, 6)})`;
  }
  return `Color(0xFF${clean.slice(0, 6)})`;
}

function hexToSwiftColor(hex: string): string {
  const clean = hex.replace(/^#/, "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return `Color(red: ${r.toFixed(3)}, green: ${g.toFixed(3)}, blue: ${b.toFixed(3)})`;
}

function isImageNode(node: DesignNode): boolean {
  return (
    node.type === "VECTOR" ||
    Boolean(node.fills?.some((f) => f.type === "IMAGE" && f.visible !== false))
  );
}

// ---------------------------------------------------------------------------
// React Native
// ---------------------------------------------------------------------------

function buildRnStyle(node: DesignNode): Record<string, unknown> {
  const style: Record<string, unknown> = {};
  if (node.layout?.layoutMode === "HORIZONTAL") style.flexDirection = "row";
  else if (node.layout?.layoutMode === "VERTICAL") style.flexDirection = "column";
  if (node.layout?.itemSpacing !== undefined) style.gap = node.layout.itemSpacing;
  if (node.layout?.padding) {
    const p = node.layout.padding;
    if (p.top !== undefined) style.paddingTop = p.top;
    if (p.right !== undefined) style.paddingRight = p.right;
    if (p.bottom !== undefined) style.paddingBottom = p.bottom;
    if (p.left !== undefined) style.paddingLeft = p.left;
  }
  if (node.geometry?.width !== undefined) style.width = node.geometry.width;
  if (node.geometry?.height !== undefined) style.height = node.geometry.height;
  const fillHex = getSolidFillHex(node);
  if (fillHex) {
    if (node.type === "TEXT") style.color = fillHex;
    else style.backgroundColor = fillHex;
  }
  const stroke = getSolidStroke(node);
  if (stroke) {
    style.borderWidth = stroke.weight;
    style.borderColor = stroke.hex;
  }
  if (typeof node.cornerRadius === "number") style.borderRadius = node.cornerRadius;
  const opacity = node.opacity ?? node.geometry?.opacity;
  if (opacity !== undefined && opacity < 1) style.opacity = opacity;
  if (node.typography) {
    if (node.typography.fontSize !== undefined) style.fontSize = node.typography.fontSize;
    if (node.typography.fontWeight !== undefined) style.fontWeight = String(node.typography.fontWeight);
  }
  return style;
}

function renderReactNative(node: DesignNode, nativewind: boolean): string {
  const componentName = toPascalCase(node.name);
  const stylesMap: Record<string, Record<string, unknown>> = {};
  const usedNames = new Map<string, number>();

  const nextStyleKey = (name: string): string => {
    const base = toCamelCase(name) || "node";
    const count = usedNames.get(base) ?? 0;
    usedNames.set(base, count + 1);
    return count === 0 ? base : `${base}${count + 1}`;
  };

  const renderNode = (n: DesignNode, depth: number): string => {
    const indent = " ".repeat(depth);
    let attr = "";
    if (nativewind) {
      const tw = generateTailwindSuggestion(n).classString;
      if (tw) attr = ` className="${tw}"`;
    } else {
      const key = nextStyleKey(n.name);
      const st = buildRnStyle(n);
      if (Object.keys(st).length > 0) {
        stylesMap[key] = st;
        attr = ` style={styles.${key}}`;
      }
    }

    if (n.type === "TEXT") {
      return `${indent}<Text${attr}>${n.characters ?? n.name}</Text>`;
    }
    if (isImageNode(n)) {
      return `${indent}<Image source={{ uri: "" }} accessibilityLabel="${n.name.replace(/"/g, "&quot;")}"${attr} />`;
    }
    if (n.children.length === 0) {
      return `${indent}<View${attr} />`;
    }
    const children = n.children.map((c) => renderNode(c, depth + 2)).join("\n");
    return `${indent}<View${attr}>\n${children}\n${indent}</View>`;
  };

  const body = renderNode(node, 4);
  const lines = [
    `// React Native suggestion for "${node.name}" (node: ${node.id})`,
    `import React from "react";`,
    `import { View, Text, Image${nativewind ? "" : ", StyleSheet"} } from "react-native";`,
    "",
    `export function ${componentName}() {`,
    "  return (",
    body,
    "  );",
    "}",
  ];
  if (!nativewind && Object.keys(stylesMap).length > 0) {
    lines.push("");
    lines.push(`const styles = StyleSheet.create(${JSON.stringify(stylesMap, null, 2)});`);
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Flutter
// ---------------------------------------------------------------------------

function renderFlutterNode(n: DesignNode, depth: number): string {
  const indent = " ".repeat(depth);
  if (n.type === "TEXT") {
    const text = (n.characters ?? n.name).replace(/'/g, "\\'");
    const styleParts: string[] = [];
    if (n.typography?.fontSize !== undefined) styleParts.push(`fontSize: ${n.typography.fontSize}`);
    if (n.typography?.fontWeight !== undefined) {
      const w = Number(n.typography.fontWeight);
      if (w >= 700) styleParts.push("fontWeight: FontWeight.bold");
      else if (w >= 600) styleParts.push("fontWeight: FontWeight.w600");
      else if (w >= 500) styleParts.push("fontWeight: FontWeight.w500");
    }
    const fillHex = getSolidFillHex(n);
    if (fillHex) styleParts.push(`color: ${hexToDartColor(fillHex)}`);
    const styleArg = styleParts.length > 0 ? `, style: const TextStyle(${styleParts.join(", ")})` : "";
    return `${indent}Text('${text}'${styleArg})`;
  }

  if (isImageNode(n)) {
    return `${indent}Image.asset('assets/${toCamelCase(n.name)}.png')`;
  }

  const decoParts: string[] = [];
  const fillHex = getSolidFillHex(n);
  if (fillHex) decoParts.push(`color: ${hexToDartColor(fillHex)}`);
  const stroke = getSolidStroke(n);
  if (stroke) decoParts.push(`border: Border.all(color: ${hexToDartColor(stroke.hex)}, width: ${stroke.weight})`);
  if (typeof n.cornerRadius === "number" && n.cornerRadius > 0) {
    decoParts.push(`borderRadius: BorderRadius.circular(${n.cornerRadius})`);
  }

  let childExpr = "";
  if (n.children.length > 0) {
    const isRow = n.layout?.layoutMode === "HORIZONTAL";
    const widget = isRow ? "Row" : "Column";
    const spacing = n.layout?.itemSpacing;
    const childLines = n.children.map((c, idx) => {
      const rendered = renderFlutterNode(c, depth + 6);
      if (spacing && idx < n.children.length - 1) {
        const spacer = isRow ? `SizedBox(width: ${spacing})` : `SizedBox(height: ${spacing})`;
        return `${rendered},\n${" ".repeat(depth + 6)}${spacer}`;
      }
      return rendered;
    });
    childExpr = `child: ${widget}(\n${" ".repeat(depth + 4)}children: [\n${childLines.join(",\n")},\n${" ".repeat(depth + 4)}],\n${" ".repeat(depth + 2)})`;
  }

  const containerArgs: string[] = [];
  if (n.geometry?.width !== undefined) containerArgs.push(`width: ${n.geometry.width}`);
  if (n.geometry?.height !== undefined) containerArgs.push(`height: ${n.geometry.height}`);
  if (n.layout?.padding) {
    const p = n.layout.padding;
    containerArgs.push(
      `padding: const EdgeInsets.fromLTRB(${p.left ?? 0}, ${p.top ?? 0}, ${p.right ?? 0}, ${p.bottom ?? 0})`,
    );
  }
  if (decoParts.length > 0) {
    containerArgs.push(`decoration: BoxDecoration(${decoParts.join(", ")})`);
  }
  if (childExpr) containerArgs.push(childExpr);

  return `${indent}Container(\n${containerArgs.map((a) => `${" ".repeat(depth + 2)}${a}`).join(",\n")},\n${indent})`;
}

function renderFlutter(node: DesignNode): string {
  const componentName = toPascalCase(node.name);
  return [
    `// Flutter suggestion for "${node.name}" (node: ${node.id})`,
    "import 'package:flutter/material.dart';",
    "",
    `class ${componentName} extends StatelessWidget {`,
    `  const ${componentName}({super.key});`,
    "",
    "  @override",
    "  Widget build(BuildContext context) {",
    "    return",
    `${renderFlutterNode(node, 6)};`,
    "  }",
    "}",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// SwiftUI
// ---------------------------------------------------------------------------

function renderSwiftNode(n: DesignNode, depth: number): string {
  const indent = " ".repeat(depth);
  const modifiers: string[] = [];

  if (n.layout?.padding) {
    const p = n.layout.padding;
    modifiers.push(
      `.padding(EdgeInsets(top: ${p.top ?? 0}, leading: ${p.left ?? 0}, bottom: ${p.bottom ?? 0}, trailing: ${p.right ?? 0}))`,
    );
  }
  if (n.geometry?.width !== undefined || n.geometry?.height !== undefined) {
    const args: string[] = [];
    if (n.geometry.width !== undefined) args.push(`width: ${n.geometry.width}`);
    if (n.geometry.height !== undefined) args.push(`height: ${n.geometry.height}`);
    modifiers.push(`.frame(${args.join(", ")})`);
  }

  const fillHex = getSolidFillHex(n);
  if (n.type === "TEXT") {
    const text = (n.characters ?? n.name).replace(/"/g, '\\"');
    const textMods: string[] = [];
    if (n.typography?.fontSize !== undefined) {
      textMods.push(`.font(.system(size: ${n.typography.fontSize}))`);
    }
    if (fillHex) textMods.push(`.foregroundColor(${hexToSwiftColor(fillHex)})`);
    return `${indent}Text("${text}")${[...textMods, ...modifiers].map((m) => `\n${indent}  ${m}`).join("")}`;
  }

  if (isImageNode(n)) {
    return `${indent}Image("${toCamelCase(n.name)}")\n${indent}  .resizable()${modifiers.map((m) => `\n${indent}  ${m}`).join("")}`;
  }

  if (fillHex) modifiers.push(`.background(${hexToSwiftColor(fillHex)})`);
  if (typeof n.cornerRadius === "number" && n.cornerRadius > 0) {
    modifiers.push(`.cornerRadius(${n.cornerRadius})`);
  }
  const opacity = n.opacity ?? n.geometry?.opacity;
  if (opacity !== undefined && opacity < 1) {
    modifiers.push(`.opacity(${opacity})`);
  }

  const stack = n.layout?.layoutMode === "HORIZONTAL" ? "HStack" : "VStack";
  const spacingArg = n.layout?.itemSpacing !== undefined ? `(spacing: ${n.layout.itemSpacing})` : "";
  if (n.children.length === 0) {
    return `${indent}Color.clear${modifiers.map((m) => `\n${indent}  ${m}`).join("")}`;
  }
  const children = n.children.map((c) => renderSwiftNode(c, depth + 2)).join("\n");
  return `${indent}${stack}${spacingArg} {\n${children}\n${indent}}${modifiers.map((m) => `\n${indent}${m}`).join("")}`;
}

function renderSwiftUI(node: DesignNode): string {
  const componentName = toPascalCase(node.name);
  return [
    `// SwiftUI suggestion for "${node.name}" (node: ${node.id})`,
    "import SwiftUI",
    "",
    `struct ${componentName}: View {`,
    "  var body: some View {",
    renderSwiftNode(node, 4),
    "  }",
    "}",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Jetpack Compose
// ---------------------------------------------------------------------------

function renderComposeNode(n: DesignNode, depth: number): string {
  const indent = " ".repeat(depth);
  const mods: string[] = [];
  if (n.geometry?.width !== undefined && n.geometry?.height !== undefined) {
    mods.push(`.size(width = ${n.geometry.width}.dp, height = ${n.geometry.height}.dp)`);
  } else if (n.geometry?.width !== undefined) {
    mods.push(`.width(${n.geometry.width}.dp)`);
  } else if (n.geometry?.height !== undefined) {
    mods.push(`.height(${n.geometry.height}.dp)`);
  }
  if (n.layout?.padding) {
    const p = n.layout.padding;
    mods.push(
      `.padding(start = ${p.left ?? 0}.dp, top = ${p.top ?? 0}.dp, end = ${p.right ?? 0}.dp, bottom = ${p.bottom ?? 0}.dp)`,
    );
  }
  const fillHex = getSolidFillHex(n);
  if (n.type !== "TEXT" && fillHex) {
    mods.push(`.background(${hexToKotlinColor(fillHex)})`);
  }
  if (typeof n.cornerRadius === "number" && n.cornerRadius > 0) {
    mods.push(`.clip(RoundedCornerShape(${n.cornerRadius}.dp))`);
  }
  const modExpr = mods.length > 0 ? `Modifier${mods.join("")}` : "Modifier";

  if (n.type === "TEXT") {
    const text = (n.characters ?? n.name).replace(/"/g, '\\"');
    const args = [`text = "${text}"`];
    if (n.typography?.fontSize !== undefined) args.push(`fontSize = ${n.typography.fontSize}.sp`);
    if (fillHex) args.push(`color = ${hexToKotlinColor(fillHex)}`);
    if (mods.length > 0) args.push(`modifier = ${modExpr}`);
    return `${indent}Text(${args.join(", ")})`;
  }

  if (isImageNode(n)) {
    return `${indent}Box(modifier = ${modExpr}) /* Image placeholder: ${n.name} */`;
  }

  if (n.children.length === 0) {
    return `${indent}Box(modifier = ${modExpr})`;
  }

  const isRow = n.layout?.layoutMode === "HORIZONTAL";
  const comp = isRow ? "Row" : "Column";
  const args = [`modifier = ${modExpr}`];
  if (n.layout?.itemSpacing !== undefined) {
    const arr = isRow ? "horizontalArrangement" : "verticalArrangement";
    args.push(`${arr} = Arrangement.spacedBy(${n.layout.itemSpacing}.dp)`);
  }
  const children = n.children.map((c) => renderComposeNode(c, depth + 2)).join("\n");
  return `${indent}${comp}(${args.join(", ")}) {\n${children}\n${indent}}`;
}

function renderCompose(node: DesignNode): string {
  const componentName = toPascalCase(node.name);
  return [
    `// Jetpack Compose suggestion for "${node.name}" (node: ${node.id})`,
    "import androidx.compose.foundation.background",
    "import androidx.compose.foundation.layout.*",
    "import androidx.compose.foundation.shape.RoundedCornerShape",
    "import androidx.compose.material3.Text",
    "import androidx.compose.runtime.Composable",
    "import androidx.compose.ui.Modifier",
    "import androidx.compose.ui.draw.clip",
    "import androidx.compose.ui.graphics.Color",
    "import androidx.compose.ui.unit.dp",
    "import androidx.compose.ui.unit.sp",
    "",
    "@Composable",
    `fun ${componentName}() {`,
    renderComposeNode(node, 2),
    "}",
  ].join("\n");
}

/**
 * Generates reviewable mobile UI code for React Native, Flutter, SwiftUI, or Jetpack Compose.
 */
export function generateMobileSnippet(
  node: DesignNode,
  options: MobileSnippetOptions,
): MobileSnippet {
  const componentName = toPascalCase(node.name);
  const unsupported = [...(node.unsupportedProperties ?? [])];

  switch (options.target) {
    case "react-native":
      return {
        target: "react-native",
        componentName,
        fileExtension: "tsx",
        code: renderReactNative(node, Boolean(options.nativewind)),
        unsupported,
      };
    case "flutter":
      return {
        target: "flutter",
        componentName,
        fileExtension: "dart",
        code: renderFlutter(node),
        unsupported,
      };
    case "swiftui":
      return {
        target: "swiftui",
        componentName,
        fileExtension: "swift",
        code: renderSwiftUI(node),
        unsupported,
      };
    case "jetpack-compose":
      return {
        target: "jetpack-compose",
        componentName,
        fileExtension: "kt",
        code: renderCompose(node),
        unsupported,
      };
  }
}
