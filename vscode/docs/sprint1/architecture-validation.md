# Sprint 1 — Phase 2 Architecture Validation

**Project:** Figcraft IDE Extensions — Sprint 1 Baseline
**Date:** 2026-12-21
**Rule:** PD-003 is **not** changed.

## Verdict

**Conditional pass.** The extension can launch the FigCraft MCP process via STDIO, manage its
lifecycle, and talk MCP to it. However, two external prerequisites are hard requirements of the
provider and are not satisfied by "install an extension" alone:

1. **A local Figcraft source checkout / build must exist** (provider is not published to npm).
2. **Figma Desktop must be open with the FigCraft plugin imported** for any design data
   (pages, nodes, selection, design context, tokens from Figma, component operations).

These are provider constraints, not architecture gaps. PD-003 (extension-managed runtime, no
separate Figcraft background service) remains in force; the smallest required adjustment is
configuration/discovery of the local Figcraft checkout path — see "Smallest required adjustment".

## 2. Evaluation per question

| # | Question | Verdict | Evidence |
|---|---|---|---|
| 1 | Launch the FigCraft MCP process | **Yes (with configured path)** | Server is a stdio MCP server; can be spawned as a child process (`node <figcraftRoot>/dist/mcp-server/index.js`, cwd = repo root, or `npx tsx packages/figcraft-design/src/index.ts`). Requires a local Figcraft checkout path setting. |
| 2 | Establish STDIO communication | **Yes** | Provider uses `StdioServerTransport` (McpServer + StdioServerTransport in `packages/core-mcp/src/index.ts`). JSON-RPC over stdin/stdout. |
| 3 | Manage the process lifecycle | **Yes** | Extension spawns the child (Node child_process), pipes stdio, kills on dispose. Provider handles SIGINT/SIGTERM (bridge.disconnect, server.close, exit 0). |
| 4 | Handle connection failures | **Yes (partial)** | Missing local checkout → spawn error; server may start its own embedded relay; design tools fail without the Figma plugin. Missing prerequisites must be diagnosable: missing server binary, missing relay, missing plugin/Figma Desktop. |
| 5 | Retrieve design context | **Conditional yes** | Requires Figma Desktop + plugin connected via relay. Tools: `get_current_page`, `get_selection`, `nodes.get` (get_node_info), `get_design_context`, `get_document_info`. Without the plugin, design tools fail (read-only REST fallback only with a Figma API token). |
| 6 | Export assets | **Yes (extension writes files)** | `export_image` returns base64 (PNG/JPG/SVG/PDF, scale param). No provider tool writes image files to disk; the extension decodes base64 and writes files with conflict handling. |
| 7 | Work without an independently installed local service | **No, as-is** | Provider not published to npm. Smallest adjustment: a `figcraft.serverPath` (or auto-discovery) configuration so the extension manages the child process of a local checkout. No independent backend is introduced (PD-003 preserved). |

## 3. Smallest required adjustment (explicit, recorded as a new decision candidate)

- Add a configuration setting, e.g. `figcraft.serverPath` (absolute path to a Figcraft clone, or a
  command template), so the extension can spawn the MCP server. If unset, the extension reports a
  clear prerequisite error. This does not alter PD-003: the extension still manages the child
  process; the local Figcraft checkout is an external prerequisite (like Figma Desktop).
- Figma Desktop + plugin import remains a documented external prerequisite (OQ-003).

## 4. Architecture validation conclusion

The validated architecture for Sprint 1:

```
VS Code extension (this repo)
  ├─ spawns child process: node <figcraft>/dist/mcp-server/index.js (cwd = figcraft repo)
  ├─ stdio MCP client (JSON-RPC, MCP SDK)
  ├─ internal provider adapter: tool calls → normalized domain models
  └─ domain/slicing logic (pure, no VS Code APIs)
External prerequisites (documented, user action):
  ├─ local Figcraft clone (source or build) providing the MCP stdio server
  └─ Figma Desktop with Figcraft plugin connected to relay (ws://127.0.0.1:3055-3060)
```

All extension-side responsibilities (views, commands, lifecycle, asset writing, markdown export,
deterministic slicing, suggestions) are buildable now; provider-side design data operations are
usable once the two external prerequisites are met.

## 5. Recorded decisions

- PD-003 remains unchanged. A new decision record is proposed (see decision-log update):
  "Provider provisioning: the VS Code extension locates a local Figcraft checkout via configuration
  (`figcraft.serverPath`) rather than requiring a published package."
- OQ-002 (Figcraft MCP process distribution) is effectively answered by this proposed decision.
