# Figcraft for VS Code

Local-first design inspection, interactive canvas, slicing, and Web/Mobile code conversion inside Visual Studio Code—powered by [storytold/figcraft](https://github.com/storytold/figcraft) (`figcraft-cli mcp`) with zero Figma Desktop or API key required.

## Prerequisites

1. **Visual Studio Code** `>= 1.96`
2. **storytold/figcraft** (`figcraft-cli` built from source or installed):
   ```bash
   git clone https://github.com/storytold/figcraft.git
   cd figcraft
   cargo build --release -p figcraft-cli
   ```
   Set **`figcraft.serverPath`** in VS Code Settings to your `figcraft` repo path (or `figcraft-cli` binary).
3. *(Optional)* **ADB** (`adb`) on `PATH` for live Android device/emulator screenshot comparison.

## Features

- **Design Browser & `Ready for dev` Filter:** Multi-page tree with node icons, QuickPick jump-to-node, recent file history, and `.fig` → `.figcraft` conversion (`Figcraft: Convert .fig to .figcraft & Open`).
- **Interactive Canvas & Prototype Mode:** Auto-rendered frame PNG with zoom/pan, click-to-inspect layer overlays, direct asset export (`PNG`/`SVG`/`JPG`/`PDF`), and clickable **Prototype Mode** screen navigation.
- **Design System & Inspector:** Variables/theme modes, shared styles, font installation status, and workspace CSS/JSON token matching (`var(--token)`).
- **Web & Mobile Code Conversion:** Multi-layer CSS, Tailwind, React/Next.js, Vue, Svelte, **React Native** (StyleSheet & NativeWind), **Flutter**, **SwiftUI**, and **Jetpack Compose (Android)**.
- **AI Agent Sharpening:** One-click **`Copy AI Prompt Pack`** (bundling existing workspace components, tokens, assets, and slicing), **Visual Diff** (`compare_design` via file or **ADB**), and native **`vscode.lm` tools**.
- **Designer ↔ Developer Comments:** View, add, reply, and resolve comments directly in VS Code.

## Development & Packaging

```bash
bun install
bun run typecheck
bun test
bun run package
code --install-extension figcraft-0.1.0.vsix
```

## License

MIT
