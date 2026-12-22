# Phase 0 Status — Extension Foundation

**Date:** 2026-12-21
**Scope:** EPIC-01 (US-001, US-002), quality scaffolding for EPIC-09 (tests land in US-020).

## Delivered

- VS Code extension project: `package.json`, `tsconfig.json`, `README.md`, `.vscodeignore`, `LICENSE`.
- Activation (`onStartupFinished`) with try/catch error handling and notifications.
- Activity Bar container `figcraft` with native Tree Views: Connection, Design Browser, Inspector,
  Asset Manager, Slicing.
- Commands (Command Palette):
  - `Figcraft: Check Provider Connection`
  - `Figcraft: Refresh Connection`
  - `Figcraft: Refresh Design Context`
  - `Figcraft: Refresh Slicing`
  - `Figcraft: Show Workspace`
- Workspace detection (info notification when no folder is open; `Figcraft: Show Workspace`
  reports the active folder).
- Configuration: `figcraft.serverPath` (string, default `""`), with live update via
  `onDidChangeConfiguration`.
- State holder `FigcraftState` (pure, no `vscode` imports) with connection status derived from
  `figcraft.serverPath`; view providers expose `onDidChangeTreeData`/`notifyChange()` so views
  refresh when state changes.
- Typecheck (`tsc --noEmit`) and compile (`tsc -p .`) pass.

## Not delivered (later phases)

- Provider process management (US-003), design browsing/inspection (US-005..US-010), asset
  export (US-011/012), code suggestions (US-013/014), deterministic slicing (US-015..US-018),
  AI-assisted slicing (US-019).

## External prerequisites still open

- `figcraft.serverPath` must point to a local Figcraft clone for provider connection features
  (PD-010). Figma Desktop + plugin remain required for design data (PD-011).
