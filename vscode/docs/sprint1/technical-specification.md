# Sprint 1 — Phase 4 Technical Specification

**Project:** Figcraft IDE Extensions — Sprint 1 Baseline
**Inputs:** discovery.md, architecture-validation.md, product-requirements.md
**Rule:** verified provider operations are distinguished from proposed internal abstractions.

## 1. System Architecture

### 1.1 High-level view

```
┌────────────────────────── VS Code Extension (this repo) ──────────────────────────┐
│  Extension Host (Node)                                                                 │
│  ├─ Extension entry (activate)                                                     │
│  ├─ Native UI: Tree Views, commands, Quick Picks, notifications                     │
│  ├─ Extension Lifecycle Manager                                                     │
│  ├─ MCP Client (JSON-RPC over stdio)                                               │
│  ├─ Provider Process Manager (spawn / kill child)                                 │
│  ├─ Provider Adapter (tool call → normalized domain models)                        │
│  ├─ Domain layer (pure TS: design context, nodes, slicing, suggestions)           │
│  └─ Asset writer (decode base64, write files into workspace)                      │
└──────────┬──────────────────────────────┬──────────────────────────────────────────┘
           │ stdio (MCP)                   │ design data (WebSocket relay, ws://127.0.0.1:3055-3060)
           ▼                              ▼
┌──────────────────── FigCraft MCP server (child process) ─────────────────────┐
│  runMcpServer() → registers tools, StdioServerTransport, Bridge → relay     │
└──────────┬──────────────────────────────────────────────────────────┬───────┘
           │ WebSocket                                                    │ design data
           ▼                                                              ▼
┌──────────────────── FigCraft relay (embedded or external) ─────────────────┐
└──────────┬──────────────────────────────────────────────────────────┬───────┘
           │ channel per Figma document
           ▼
┌──────────────────── Figma Desktop + Figcraft plugin (external prerequisite) ─┐
└───────────────────────────────────────────────────────────────────────────────�┘
```

### 1.2 Runtime decisions (validated)
- The extension spawns the FigCraft MCP server as a child process:
  - Preferred: `node <figcraftRoot>/dist/mcp-server/index.js` with `cwd = figcraftRoot`.
  - Alternative: `npx tsx packages/figcraft-design/src/index.ts` (source run).
  - Located via configuration `figcraft.serverPath` (absolute path to a Figcraft clone) or
    auto-discovery (common parent directory containing `dist/mcp-server/index.js`).
- No independent Figcraft background service is introduced (PD-003 preserved).
- The FigCraft server, on its own, starts/attaches an embedded relay if none is found; the Figma
  plugin connects to the relay itself. The extension does not manage the relay.

### 1.3 Component architecture

```
src/
├── extension.ts            # activation, command registration, views, lifecycle wiring
├── lifecycle/              # ExtensionLifecycleManager (start/stop child, state machine)
├── mcp/                    # MCP client wrapper: spawn, stdio transport, JSON-RPC, tool listing, tool call
├── provider/               # ProviderProcessManager, provider diagnostics (prerequisites)
├── adapter/                # ProviderToolAdapter: map provider tool names/params to internal domain calls
├── domain/                 # pure models & logic (no vscode imports)
│   ├── design/             # DesignContext, Node, Selection, Page
│   ├── asset/              # AssetRef, ExportRequest, ExportResult
│   ├── slicing/            # SlicingEngine input/output models
│   └── suggestion/         # css/tailwind suggestion mappers
├── ui/                     # Tree View providers, Inspector view models, webview-free panels
├── commands/               # command implementations
├── workspace/              # workspace awareness detection (fs only)
└── test/                   # unit/integration tests
```

Rules (PD-001, PD-007): `domain/`, `slicing/`, `suggestion/` must not import `vscode`.

## 2. Provider Integration Contract

### 2.1 Transport
- Client→server: MCP stdio (JSON-RPC 2.0 via @modelcontextprotocol/sdk). Server name "FigCraft".
- Server→design data: WebSocket to relay (`ws://127.0.0.1:3055-3060`), channel per Figma document.

### 2.2 Verified provider operations (read-only, used by Sprint 1)

| Provider tool (MCP name) | Kind | Parameters | Returns | Used by |
|---|---|---|---|---|
| `ping` | custom | — | health | diagnostics |
| `get_mode`, `set_mode` | custom | — | mode info | diagnostics |
| `get_design_guidelines`, `get_creation_guide` | custom | — | text | diagnostics/help |
| `join_channel`, `get_channel` | custom | channelId? | channel info | design data routing |
| `get_document_info` | custom | — | name, currentPage, pages[] | design browser |
| `get_current_page` | custom | maxNodes?, maxDepth? | page tree (compressed) | design browser |
| `get_selection` | bridge | — | selection nodes | design browser/inspector |
| `set_current_page`, `set_selection` | bridge | pageId/nodeIds | ack | selection sync |
| `nodes` (`get`) | endpoint→bridge | nodeId, detail?, maxDepth? | node detail | inspector, hierarchy |
| `nodes` (`get_batch`) | — | nodeIds[], detail? | batch node details | bulk fetch |
| `nodes` (`search`) | — | name?, type? | search results | navigation |
| `get_design_context` | bridge | nodeId, framework? | tree + resolved variables/styles/components | inspector, slicing input, suggestions |
| `audit_node`, `verify_design` | custom | nodeId? | audit info | diagnostics |
| `export_image` | custom | nodeId, format?, scale? | base64 image (PNG/JPG/SVG/PDF) | asset export |
| `create_image_frame_from_local`, `fill_existing_image_from_local` | bridge | filePath | created node | asset import (out of MVP) |
| `list_tokens` | custom | filePath | token list (DTCG) | workspace awareness |
| `export_tokens` | bridge | — | DTCG content | token export |
| `reverse_sync_tokens` | bridge | filePath | writes DTCG file | token export to disk |
| `sync_tokens`, `diff_tokens`, `cache_tokens`, `list_cached_tokens`, `scan_styles`, `diff_styles`, `get_registered_styles`, `search_design_system` | various | filePath? etc. | token/style data | token capabilities (workspace awareness / inspection) |

Write/other tools (create_*, update_*, lint, components CRUD, etc.) are **not** used by Sprint 1
MVP (PD-002: reuse design inspection; creation is out of the initial product scope per mvp-scope "Explicitly Out of Scope" — creation tools are provider capabilities but not Sprint 1 MVP features).

### 2.3 Proposed internal provider abstraction (not a verified provider operation)

The extension defines its own thin adapter layer, independent of provider tool names where the
provider does not expose a stable tool:

```
interface DesignProvider {
  getCurrentPage(): Promise<DesignPage>;
  getSelection(): Promise<Selection>;
  getNode(id): Promise<Node>;
  getDesignContext(rootId, framework?): Promise<DesignContext>;
  exportImage(nodeId, format, scale): Promise<{format, base64}>;
  listTokens(filePath?): Promise<TokenList>;
  ...
}
```

Internal domain models (Node, DesignContext, DesignPage, Selection, AssetRef, TokenRef) are
implemented in `domain/`; provider tool names are encapsulated in the adapter. This is a
proposed internal abstraction, required because provider tool names may change between versions.

## 3. Domain Model

### 3.1 Node
- id (string, e.g. "1:23"), name, type (FRAME, TEXT, RECTANGLE, ELLIPSE, VECTOR, INSTANCE, COMPONENT, GROUP, ...), 
- geometry: x, y, width, height (numbers, Figma units), rotation, opacity.
- layout: layoutMode (NONE/HORIZONTAL/VERTICAL), primaryAxisAlign, counterAxisAlign, itemSpacing, padding.
- visual: fills[], strokes[], effects[], characters (text), styleId, variableId bindings.
- parentId, children[] (ids).
- source: provider node id preserved for traceability.

### 3.2 DesignContext
- page (id, name), selection (node ids), nodes tree (from get_current_page / get_design_context tree).
- resolved references: variables[], styles[], components[] (from get_design_context resolution).

### 3.3 AssetRef
- nodeId, format (PNG/JPG/SVG/PDF), scale, base64 (from export_image).

### 3.4 Slicing output model (see §7)

## 4. MCP Adapter Design

- `McpClient` (src/mcp/): wraps the MCP SDK stdio client transport; exposes `listTools()`, `callTool(name, args)`.
- `ProviderProcessManager`: spawns the configured server command, pipes stdin/stdout, resolves on
  "ready" (first MCP initialize response), kills on dispose; tracks state
  (starting/connected/disconnected/error) and prerequisites diagnostics (missing path, node version).
- Adapter maps provider tool names to domain operations (table in §2.2). Error mapping:
  - tool not found → capability unavailable (feature disabled with message).
  - tool call error / timeout → mapped to domain error with provider message.
- Normalization: provider responses converted into domain models; provider-specific types do not
  leak into domain layer.

## 5. Extension Lifecycle Design

States: `inactive → activating → ready`, plus connection states
`disconnected | starting | connecting | connected | error` (from backlog US-004).

- Activation: on `onStartupFinished` (or command) — lazy activation preferred to reduce overhead
  (US-001 "No unnecessary activation overhead").
- Child process: spawned when provider not already connected; killed on extension deactivate
  (`child.kill()`; provider exits on SIGTERM). No orphaned process (US-003 AC).
- Reconnection: on demand (command) and on window focus; retry with backoff; distinguish
  "missing local Figcraft checkout" vs "server started but Figma plugin not connected".
- Views update from a central extension state; refresh commands re-query provider.

## 6. Slicing Engine Specification (deterministic)

Input: DesignContext (node tree, selection, resolved variables/styles/components).
Steps:
1. Normalize nodes into a node model preserving parent-child relationships and source ids.
2. Classify nodes: frame/layout group vs text vs image vs interactive (component instance) vs other.
3. Identify layout groups (containers with auto-layout), repeated structures (by normalized
   signature: type + geometry + styles), probable component boundaries (instances / component refs).
4. Produce implementation tree (nested), component candidates (with ambiguity flags),
   asset requirements (image nodes), implementation checklist, warnings for ambiguous structures.
Deterministic: pure function of input; same input + algorithm version → same output.
Output serialized to Markdown with source node references per item; ambiguous items explicitly
marked "suggestion".
Provider has no slicing tool (verified) → this is a proposed internal capability built on the
domain model (PD-004).

## 7. Asset Export Specification

- Trigger: export selected nodes / current selection or explicit node ids.
- For each node: call provider `export_image` with format and scale (defaults: PNG, scale 2).
- Provider returns base64. The extension decodes and writes the file into the chosen destination
  (workspace folder). File name derived from node name (sanitized) + extension.
- Conflict rule: if the target path exists, do not overwrite; prompt the user (compare options:
  skip / rename / overwrite with confirmation). Never overwrite silently.
- Failures (unsupported node type, decode error, provider error) reported individually; other
  assets still exported.
- Export results listed with file paths (copy path action).

## 8. Error Handling Strategy

Error taxonomy (internal, mapped to user messages):
- `PrerequisiteError`: missing Node, missing local Figcraft checkout, missing Figma Desktop/plugin.
- `ConnectionError`: relay/MCP process failure, stdio closed, timeout.
- `CapabilityError`: requested provider tool/capability not available (with hint).
- `ProviderToolError`: tool call failed (map provider message; keep provider message for diagnostics).
- `AssetError`: export failure for a single asset (others continue).
- `ValidationError`: invalid arguments (e.g., path outside workspace).
- Design data unavailable (no plugin): design features disabled with a clear message; read-only
  REST fallback is a provider detail, not assumed by the extension.

Rules: no unhandled promise rejections; errors surfaced via VS Code notifications + tree status;
deterministic features degrade gracefully (missing properties → "unsupported", not crash).

## 9. Security Design

- Local-first (PD-009): workspace analysis reads files only; no upload except explicit AI consent.
- Asset export path confinement: destination resolved inside workspace; reject `..` traversal.
- Duplicate handling requires explicit user action.
- Secrets: connection uses no secrets in Sprint 1 (stdio child with configured command); if
  credentials are added later, use VS Code SecretStorage.
- Child process spawn uses `child_process.spawn` with explicit command/args; no shell.

## 10. Testing Strategy

- Unit: domain models, normalization, slicing engine (deterministic golden tests), suggestion mappers, asset filename/ conflict logic, workspace detection.
- Provider adapter: fake provider tool server (in-process MCP stdio fake) covering each tool in §2.2; error mapping tests.
- MCP/process lifecycle: spawn/kill tests (mock child_process), missing-path diagnostics, stdio protocol tests.
- Extension integration: VS Code extension test harness (commands, tree views, notifications) for MVP-01..MVP-05.
- Asset export: base64 decode, path confinement, conflict/overwrite rules, per-asset error reporting.
- Regression: deterministic slicing output stability tests (same input → same output).
- Contract tests: provider tool registry snapshot (schema/tools.yaml) to detect provider capability changes.

## 11. Verified vs Proposed (summary)

Verified (provider operations, from discovery): ping, get_mode, get_design_guidelines, get_creation_guide, join_channel, get_channel, get_document_info, get_current_page, get_selection, set_current_page, set_selection, nodes.get/get_batch/search, get_design_context, audit_node, verify_design, export_image, image import tools, token tools (list_tokens, export_tokens, reverse_sync_tokens, sync_tokens, diff_tokens, cache_tokens, list_cached_tokens, scan_styles, diff_styles, get_registered_styles, search_design_system).
Proposed (internal to this extension): design context/selection abstraction, node model, asset writing, deterministic slicing engine, CSS/Tailwind suggestion mappers, workspace awareness detection, AI-assisted slicing (P2), UI views/commands, lifecycle management.
