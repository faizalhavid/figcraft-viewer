# Product Decision Log — Figcraft IDE Extensions

**Project:** Figcraft IDE Extensions  
**Release:** Sprint 1  
**Status:** Baseline Decisions  
**Date:** 2026-12-21

## PD-001 — IDE Platform Strategy

**Decision:** VS Code First.

**Rule:**
- Sprint 1 exclusively targets Visual Studio Code.
- Zed and IntelliJ IDEA are excluded from the initial implementation.
- Shared business logic should remain portable where practical.
- VS Code-specific functionality belongs in the IDE adapter.

**Rationale:**
Reduce initial implementation complexity and validate product value before expanding to additional IDEs.

## PD-002 — Design Provider

**Decision:** FigCraft.

**Reference:** https://github.com/DivikWu/figcraft

**Rule:**
- Use the existing FigCraft project as the primary design integration provider.
- Investigate and reuse its supported MCP capabilities.
- Do not duplicate existing FigCraft capabilities unnecessarily.
- Build developer-oriented features on top of its design context.

**Rationale:**
Reuse existing design inspection, design context, component, and token capabilities instead of building a new design integration from scratch.

**Constraint:**
Validate the actual MCP tools, transport, authentication, licensing, and supported operations before finalizing the integration contract.

## PD-003 — Runtime Strategy

**Decision:** Extension-managed runtime.

**Rule:**
- The user installs Figcraft through VS Code extension installation.
- No separately installed Figcraft local background service should be required for the target experience.
- The extension may manage a child process when required by the FigCraft MCP integration.
- External prerequisites must be documented explicitly.
- Avoid introducing an independent backend during Sprint 1.

**Rationale:**
Keep installation, lifecycle, and configuration as simple as possible.

## PD-004 — Slicing Strategy

**Decision:** Deterministic + AI-assisted slicing.

**Rule:**
- Deterministic slicing is the foundation.
- AI provides optional interpretation and recommendations.
- The developer retains control over implementation.
- Generated code must be reviewed before being applied.
- Both capabilities should consume a common slicing domain model.

**Rationale:**
Provide predictable baseline behavior while allowing more advanced design interpretation.

## PD-005 — UI Strategy

**Decision:** Native VS Code UI First.

**Rule:**
- Prefer native Tree Views, commands, context menus, Quick Picks, and editor integrations.
- Use Webview only when native components cannot reasonably represent the required information.
- Follow VS Code interaction conventions.
- Avoid building an entirely separate application inside the IDE.

**Rationale:**
Maintain familiarity, performance, and consistency with the developer's existing environment.

## PD-006 — Initial Product Scope

**Decision:** Developer-focused design-to-code workflow.

**Rule:**
Sprint 1 prioritizes:
1. Design connection.
2. Design browsing and selection.
3. Design inspection.
4. Asset extraction.
5. Code suggestions.
6. Slicing breakdown.

Advanced collaboration, automated code modification, and visual regression are deferred.

## PD-007 — Multi-IDE Architecture

**Decision:** Multi-IDE extensibility without multi-IDE implementation.

**Rule:**
- Sprint 1 ships only VS Code.
- Domain models should not depend on VS Code APIs.
- Platform-specific APIs must be isolated.
- No Zed or IntelliJ adapter is required during Sprint 1.

## PD-008 — AI Integration

**Decision:** Optional AI integration.

**Rule:**
- Deterministic features must operate independently of AI.
- AI provider integration should be abstracted.
- BYOK and local-model support remain architectural considerations, not Sprint 1 commitments.
- AI requests involving source code must respect explicit user consent.

## PD-009 — Data and Privacy

**Decision:** Local-first processing.

**Rule:**
- Keep workspace analysis local.
- Store connection secrets using VS Code SecretStorage where appropriate.
- Do not upload entire repositories to an AI provider by default.
- Do not silently modify project files.
- Make external data transmission transparent.

---

## Unresolved Decisions

| ID | Decision | Status |
|---|---|---|
| OQ-001 | Exact FigCraft repository version / fork strategy | Open |
| OQ-002 | FigCraft MCP process distribution | Open |
| OQ-003 | Whether Figma Desktop must remain open | Open |
| OQ-004 | AI provider and authentication model | Open |
| OQ-005 | Initial framework-specific code generation | Open |
| OQ-006 | Whether a companion Webview is needed for visual comparison | Open |
| OQ-007 | Commercial licensing and distribution strategy | Open |

**Governance:** Any change to PD-001 through PD-009 must be recorded as a new decision or an explicit revision, with rationale and impact.
