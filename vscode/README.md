# Figcraft IDE Extensions (Sprint 1 baseline)

VS Code extension for the Figcraft design provider. Sprint 1 Phase 0 delivers the extension
foundation: activation, Activity Bar container, native Tree Views, command registration,
workspace detection, configuration, and error/notification handling.

## Prerequisites

- Visual Studio Code >= 1.96
- Node.js >= 20 (only needed for compiling TypeScript; the extension itself runs on the VS Code
  extension host)

## Setup

```bash
npm install
npm run compile
```

Then open the folder in VS Code and press F5 to launch the Extension Development Host.

## Configuration

- `figcraft.serverPath`: path to a local FigCraft clone (directory containing
  `dist/mcp-server/index.js` or the repository root). Required for provider connection features.

## Commands

- `Figcraft: Check Provider Connection`
- `Figcraft: Refresh Connection`
- `Figcraft: Refresh Design Context`
- `Figcraft: Refresh Slicing`
- `Figcraft: Show Workspace`

## Views (Activity Bar container "Figcraft")

- Connection
- Design Browser
- Inspector
- Asset Manager
- Slicing

## Out of scope for this phase

Provider process management, design browsing/inspection, asset export, code suggestions, and
slicing. Those land in later phases (see `docs/sprint1/`).

## License

MIT
