import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as core from "../src/core";
import type { DesignNode } from "../src/domain/design/models";

const mobileNode: DesignNode = {
  id: "40:1",
  name: "Profile Card",
  type: "FRAME",
  cornerRadius: 12,
  opacity: 0.9,
  geometry: { width: 320, height: 120 },
  layout: {
    layoutMode: "HORIZONTAL",
    itemSpacing: 12,
    padding: { top: 16, right: 16, bottom: 16, left: 16 },
  },
  fills: [{ type: "SOLID", color: { r: 1, g: 1, b: 1, a: 1, hex: "#FFFFFF" } }],
  strokes: [{ type: "SOLID", weight: 1, color: { r: 0.88, g: 0.88, b: 0.88, a: 1, hex: "#E0E0E0" } }],
  children: [
    {
      id: "40:2",
      name: "Avatar",
      type: "VECTOR",
      geometry: { width: 48, height: 48 },
      children: [],
    },
    {
      id: "40:3",
      name: "Username",
      type: "TEXT",
      characters: "Alex",
      typography: { fontSize: 18, fontWeight: 700 },
      fills: [{ type: "SOLID", color: { r: 0.06, g: 0.09, b: 0.16, a: 1, hex: "#0F172A" } }],
      children: [],
    },
  ],
};

function makeTempDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "figcraft-s5-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
  }
  return dir;
}

describe("Sprint 5 — Mobile Detection & Code Conversion", () => {
  test("detectWorkspaceProfile detects React Native, Flutter, SwiftUI, and Jetpack Compose", () => {
    const rnDir = makeTempDir({
      "package.json": JSON.stringify({
        dependencies: { "react-native": "0.76.0", nativewind: "^4.0.0" },
      }),
    });
    const flutterDir = makeTempDir({
      "pubspec.yaml": "name: my_app\ndependencies:\n  flutter:\n    sdk: flutter\n",
    });
    const swiftDir = makeTempDir({
      "Package.swift": "// swift-tools-version:5.9\nimport PackageDescription",
    });
    const composeDir = makeTempDir({
      "app/build.gradle.kts": "android { buildFeatures { compose = true } }",
    });

    try {
      const rn = core.detectWorkspaceProfile(rnDir);
      expect(rn.framework).toBe("react-native");
      expect(rn.styling).toContain("nativewind");

      expect(core.detectWorkspaceProfile(flutterDir).framework).toBe("flutter");
      expect(core.detectWorkspaceProfile(swiftDir).framework).toBe("swiftui");
      expect(core.detectWorkspaceProfile(composeDir).framework).toBe("jetpack-compose");
    } finally {
      fs.rmSync(rnDir, { recursive: true, force: true });
      fs.rmSync(flutterDir, { recursive: true, force: true });
      fs.rmSync(swiftDir, { recursive: true, force: true });
      fs.rmSync(composeDir, { recursive: true, force: true });
    }
  });

  test("generateMobileSnippet generates React Native (StyleSheet & NativeWind)", () => {
    const rnStyle = core.generateMobileSnippet(mobileNode, { target: "react-native" });
    expect(rnStyle.fileExtension).toBe("tsx");
    expect(rnStyle.code).toContain("StyleSheet.create");
    expect(rnStyle.code).toContain("<View");
    expect(rnStyle.code).toContain("<Text");
    expect(rnStyle.code).toContain("<Image");

    const rnNw = core.generateMobileSnippet(mobileNode, {
      target: "react-native",
      nativewind: true,
    });
    expect(rnNw.code).toContain('className="');
    expect(rnNw.code).not.toContain("StyleSheet.create");
  });

  test("generateMobileSnippet generates Flutter Dart widget", () => {
    const flutter = core.generateMobileSnippet(mobileNode, { target: "flutter" });
    expect(flutter.fileExtension).toBe("dart");
    expect(flutter.code).toContain("class ProfileCard extends StatelessWidget");
    expect(flutter.code).toContain("BoxDecoration(");
    expect(flutter.code).toContain("BorderRadius.circular(12)");
    expect(flutter.code).toContain("Row(");
    expect(flutter.code).toContain("Text('Alex'");
  });

  test("generateMobileSnippet generates SwiftUI View", () => {
    const swift = core.generateMobileSnippet(mobileNode, { target: "swiftui" });
    expect(swift.fileExtension).toBe("swift");
    expect(swift.code).toContain("struct ProfileCard: View");
    expect(swift.code).toContain("HStack(spacing: 12)");
    expect(swift.code).toContain('Text("Alex")');
    expect(swift.code).toContain(".cornerRadius(12)");
  });

  test("generateMobileSnippet generates Jetpack Compose @Composable", () => {
    const compose = core.generateMobileSnippet(mobileNode, { target: "jetpack-compose" });
    expect(compose.fileExtension).toBe("kt");
    expect(compose.code).toContain("@Composable");
    expect(compose.code).toContain("fun ProfileCard()");
    expect(compose.code).toContain("Arrangement.spacedBy(12.dp)");
    expect(compose.code).toContain('text = "Alex"');
    expect(compose.code).toContain("RoundedCornerShape(12.dp)");
  });
});
