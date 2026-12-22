# Sprint 4 — Completion Status (Pre-Zed VS Code Anchor)

**Date:** 2026-12-23
**Status:** Complete

## Delivered

- **Navigation & FigCraft UX:** Node `ThemeIcon`s, Status Bar item, `figcraft.pullSelection`, `figcraft.jumpToNode`, `figcraft.exportFigcraftTokens`.
- **High-Fidelity Mappers:** `INNER_SHADOW` + multi-shadow + `var(--token, fallback)` substitution in `cssMapper.ts`; expanded `rounded-*`, `border`, `opacity-*`, `shadow-md`, `text-*` in `tailwindMapper.ts`.
- **Slicing & Batch Export:** Interactive checklist check-off (`[x]`/`[ ]`) synced to Markdown + `figcraft.exportSlicingAssets` batch export.
- **Core Anchor (`PD-007`):** Pure barrel export at `src/core/index.ts` (zero `vscode` imports).
- **Tests:** 52 pass, 0 fail across 16 test files (`test/sprint4.test.ts` added).
