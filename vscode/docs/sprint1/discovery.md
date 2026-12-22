# Sprint 1 — Phase 1 Discovery Report: Figcraft Provider

**Project:** Figcraft IDE Extensions — Sprint 1 Baseline
**Provider repo:** https://github.com/DivikWu/figcraft (cloned and inspected at commit on 2026-12-21)
**Date:** 2026-12-21

> Note: `docs/techincal-architecture.md` in the input set is misnamed — its content is the
> initial product backlog (duplicate of the backlog source). It is not an architecture document.

## 1. Repository structure

Monorepo (npm workspaces), TypeScript, Node >= 20, ESM, Biome + tsup + vitest.

```
figcraft/
├── schema/tools.yaml            # single source of truth for tool metadata
├── packages/
│   ├── adapter-figma/          # Figma plugin (code.ts, ui.html, manifest.base.json)
│   ├── core-mcp/               # MCP stdio server, tool registration, Bridge (relay client)
│   ├── figcraft-design/        # MCP server entry (runMcpServer)
│   ├── relay/                  # WebSocket relay (MCP <-> Figma plugin)
│   ├── quality-engine/         # audit / lint / rules engine
│   └── shared/                 # protocol types, port ranges, constants
├── skills/, content/, docs/
└── tests/
```

Built artifacts: `npm run build` → `dist/mcp-server/index.js`, `dist/relay/index.js`, `dist/plugin/*`, root `manifest.json`.

## 2. MCP tools (verified from `schema/tools.yaml` + generated registry)

Core toolset (default enabled, ~44 tools), read/write access levels (`read` always allowed; `create` allowed with `FIGCRAFT_ACCESS=create|edit`; `edit` only with `FIGCRAFT_ACCESS=edit`):

- **Connection/mode:** `ping`, `get_mode`, `set_mode`, `get_design_guidelines`, `get_creation_guide`, `join_channel`, `get_channel`
- **Design context:** `get_document_info`, `get_current_page` (`maxNodes`, `maxDepth`), `get_selection`, `set_current_page`, `set_selection`, `join_channel`
- **Node operations (via `nodes`):** `get` (→ `get_node_info`, detail: summary/standard/full), `get_batch` (→ `get_node_info_batch`), `search` (→ `search_nodes`), plus patch/delete/clone/reparent/list
- **Design context extraction:** `get_design_context` (`nodeId`, optional `framework`), `audit_node`, `verify_design`, `execute_js`, `text_scan`
- **Asset export/import:** `export_image` (`nodeId`, `format` ∈ {PNG, JPG, SVG, PDF}, `scale`), `create_image_frame_from_local` / `fill_existing_image_from_local` (local image import), `import_html` (`html`/`filePath`/`url`)
- **Tokens:** `list_tokens` (DTCG JSON file), `export_tokens`, `reverse_sync_tokens` (writes DTCG file), `sync_tokens` (DTCG→Figma), `diff_tokens`, `cache_tokens`, `list_cached_tokens`, `scan_styles`, `diff_styles`, `get_registered_styles`, `search_design_system`
- **Components:** `create_component`, `create_component_set`, `update_component`, `delete_component`, `create_component_from_node`, `create_instance`, `create_instances`, `layout_component_set`, `bind_component_property`, `swap_instance`, `detach_instance`, `reset_instance_overrides`, `get_instance_overrides`, `add_component_property`, `update_component_property`, `delete_component_property`, `audit_components`
- **UI primitives:** `create_frame`, `create_text`, `create_svg`, `create_line`, `create_star`, `create_polygon`, `create_rectangle`, `create_ellipse`, `create_section`, `group_nodes`, `flatten_node`, `boolean_operation`
- **Icons/images:** `icon_search`, `icon_collections`, `icon_create`, `image_search`, `image_preview`
- **Quality (P1/P2 candidates):** `lint_check`, `lint_fix_all`, prototype tools, reactions/annotations.

Non-core toolsets are disabled by default; additional toolsets loadable via `load_toolset`. Verified via `packages/core-mcp/src/tools/_registry.ts`.

## 3. MCP transport

- **Client ↔ MCP server:** stdio (`StdioServerTransport`) — the VS Code extension (or any MCP client) launches the FigCraft MCP server and speaks MCP JSON-RPC over stdin/stdout.
- **Internal bridge:** the MCP server connects to a WebSocket relay (`ws` package) on port range 3055–3060 (default 3055, host 127.0.0.1). The Figma plugin also connects to the relay via WebSocket. Relay routes messages per channel (`join_channel`); each Figma document has its own channel.

## 4. MCP server startup requirements

- Runtime: Node >= 20.
- Entry: `packages/figcraft-design/src/index.ts` → built to `dist/mcp-server/index.js` (tsup, ESM, node20 target; `ws` kept external).
- Startup sequence in `packages/core-mcp/src/index.ts` (`runMcpServer`): connect to configured relay URL → probe relay ports → if none found, start an **embedded relay** → auto-discover plugin channel → connect stdio transport.
- The server is not published to npm (`figcraft-design` not on npm; README says so explicitly). It can be run from source via `npx tsx packages/figcraft-design/src/index.ts`.

## 5. Figma plugin requirements

- Build required: `npm run build` produces root `manifest.json` + `dist/plugin/{code.js,ui.html}`; import via Figma Desktop → Plugins → Development → Import plugin from manifest.
- Plugin manifest (`packages/adapter-figma/manifest.base.json`): `editorType: ["figma"]`, permissions `teamlibrary`, network access to `ws://localhost:3055..3060`.
- Figma Desktop must be open and the plugin connected to the relay for design data.

## 6. WebSocket relay requirements

- Port range 3055–3060 (env `FIGCRAFT_RELAY_HOST`, `FIGCRAFT_RELAY_PORT_RANGE`?), heartbeat, channel-based pub/sub; MCP server starts an embedded relay if none exists. Plugin connects to relay; relay forwards requests to plugin for the current channel.

## 7. Design inspection capabilities (verified)

Design data path: MCP server (stdio) → Bridge → WebSocket relay → Figma plugin (per document channel).

| Capability | Tool(s) | Notes |
|---|---|---|
| Current page | `get_current_page` | compressed tree, `maxNodes`/`maxDepth` control |
| Page list / current page id | `get_document_info` | name, currentPage, pages[] |
| Current selection | `get_selection` | count + nodes (id/name/type) |
| Node detail (by id / URL) | `nodes.get` → `get_node_info` | detail levels summary/standard/full; auto-degrades large nodes |
| Node search | `nodes.search` → `search_nodes` | by name, optional type filter |
| Batch node fetch | `nodes.get_batch` → `get_node_info_batch` | |
| Full design context of a node (tree + resolved variables/styles/components) | `get_design_context` | `nodeId`, optional `framework` hint |
| Node metadata audit | `audit_node`, `verify_design` | |

Read-only operations degrade to the Figma REST API when the plugin is offline, only if a Figma API token is configured (`packages/core-mcp/src/rest-fallback.ts`). Otherwise design tools fail with timeout/connection errors.

## 8. Asset export capabilities (verified)

- `export_image`: `nodeId`, `format` ∈ {PNG, JPG, SVG, PDF}, `scale` (raster default 2). Returns base64 image data. PNG/JPG previewable inline; SVG/PDF returned as base64 text.
- There is **no provider tool that writes exported images to disk**. The extension (or user) must decode the base64 and write the file.
- Local image import exists: `create_image_frame_from_local`, `fill_existing_image_from_local` (require a local `filePath`); `import_html` accepts html/filePath/url.
- Token export to disk: `reverse_sync_tokens({ filePath })` writes a DTCG JSON file.

## 9. Design context retrieval

Covered by tools in §7 (`get_current_page`, `get_selection`, `nodes.get`, `get_design_context`, `get_document_info`). `get_design_context` also resolves referenced variables, styles, and components (boundVariables/styleIds/component refs) into structured metadata — directly useful for tokens/components capabilities.

## 10. Token and component capabilities (verified)

Tokens:
- `list_tokens` (parse DTCG JSON file), `export_tokens` (Figma variables → DTCG content), `reverse_sync_tokens` (Figma variables → DTCG file), `sync_tokens` (DTCG file → Figma), `diff_tokens`, `cache_tokens`, `list_cached_tokens`, `scan_styles`, `diff_styles`, `get_registered_styles`, `search_design_system`.

Components:
- CRUD/set/instance operations listed in §2 (create/update/delete component, component set, instances, property bindings, overrides, audit), plus resolved components via `get_design_context`.

## 11. Runtime dependencies

Node >= 20. Runtime deps of `figcraft-design`: `@figcraft/core-mcp`, `@modelcontextprotocol/sdk` (^1.27), `ws` (^8.18), `zod` (^3.23). Build: tsup, esbuild (plugin bundle), vitest, biome. Figma plugin runtime: Figma Desktop (plugin sandbox).

## 12. Licensing and distribution

- License: MIT (root `package.json` `"license": "MIT"`, README "License: MIT").
- Distribution: **not published** — `figcraft-design` is not on npm (explicitly stated in README); Figma plugin not on Figma Community. The provider must be obtained by cloning https://github.com/DivikWu/figcraft and building from source. `npx figcraft-design` is mentioned as future possibility only.
- Therefore the VS Code extension cannot assume a published provider package; it must locate a local Figcraft checkout/build (config setting or discovery), or run from source via `tsx`.

## Verified capability summary

| Capability | Available in provider | Requires Figma plugin? |
|---|---|---|
| MCP stdio server | Yes | n/a |
| Design context / browsing / node detail | Yes | Yes (plugin via relay) |
| Design context extraction (`get_design_context`) | Yes | Yes |
| Asset image export (base64) | Yes | Yes |
| Local image import | Yes | n/a (local files) |
| Token listing/export/sync | Yes | tokens from Figma vars (plugin) / DTCG file (n/a) |
| Component operations | Yes | Yes for Figma-side ops |
| CSS/Tailwind code generation | No (provider does not generate framework code; `get_design_context` gives structured data the extension can map deterministically) | — |

## 13. Key limitations found during discovery

1. Provider is not published to npm → extension needs a local Figcraft checkout path (or `tsx` source run).
2. Design data (pages, nodes, selection, design context) requires Figma Desktop with the Figcraft plugin connected via the relay. Without the plugin, design tools fail (REST fallback only for read-only with token).
3. Asset export returns base64 only; the extension must write files.
4. There is no provider-side Markdown slicing output; deterministic slicing must be built in the extension from the design context domain model.
5. Provider has no code-generation (CSS/Tailwind) tools; suggestions must be derived from design metadata by the extension (deterministic mappers).
6. `docs/techincal-architecture.md` is a duplicate of the backlog (mislabeled input).
