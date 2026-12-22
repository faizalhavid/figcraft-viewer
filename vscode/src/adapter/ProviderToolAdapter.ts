import type { AssetFormat } from "../domain/asset/exporter";
import type {
  DesignColor,
  DesignComment,
  DesignContext,
  DesignEffect,
  DesignFill,
  DesignGeometry,
  DesignLayout,
  DesignNode,
  DesignPage,
  DesignReaction,
  DesignSelection,
  DesignStroke,
  DesignStyleRef,
  DesignSystemSummary,
  DesignTypography,
  TokenRef,
} from "../domain/design/models";
import type { McpClientLike, McpToolCallResult } from "../mcp/McpClient";

export interface DesignDiffItem {
  id: string;
  name: string;
  type: string;
  kind: string;
  percent?: number;
  offset?: { x?: number; y?: number };
  note?: string;
}

export interface DesignCompareResult {
  changedPercent: number;
  total: number;
  sameSize?: boolean;
  differences: DesignDiffItem[];
}

export interface DesignProvider {
  getCurrentPage(options?: { maxDepth?: number; maxNodes?: number }): Promise<DesignPage>;
  getSelection(): Promise<DesignSelection>;
  getNode(nodeId: string, options?: { detail?: string; maxDepth?: number }): Promise<DesignNode>;
  getDesignContext(rootId: string, framework?: string): Promise<DesignContext>;
  listTokens(filePath?: string): Promise<TokenRef[]>;
  exportImage(
    nodeId: string,
    format?: AssetFormat,
    scale?: number,
  ): Promise<{ format: AssetFormat; base64: string }>;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asId(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function extractPayload(result: McpToolCallResult): unknown {
  if (result.structuredContent !== undefined) {
    return result.structuredContent;
  }
  const textPart = result.content?.find((c) => typeof c.text === "string")?.text;
  if (!textPart) {
    return {};
  }
  try {
    return JSON.parse(textPart);
  } catch {
    return { text: textPart };
  }
}

export function rgbaToHex(color: { r: number; g: number; b: number; a?: number }): string {
  const toByte = (v: number): string => {
    const scaled = v <= 1 ? Math.round(v * 255) : Math.round(v);
    const clamped = Math.max(0, Math.min(255, scaled));
    return clamped.toString(16).padStart(2, "0").toUpperCase();
  };
  const hex = `#${toByte(color.r)}${toByte(color.g)}${toByte(color.b)}`;
  if (color.a !== undefined && color.a < 1) {
    return `${hex}${toByte(color.a)}`;
  }
  return hex;
}

function normalizeColor(raw: unknown): DesignColor | undefined {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (/^#[0-9a-fA-F]{6,8}$/.test(trimmed)) {
      const hex = trimmed.toUpperCase();
      const r = parseInt(hex.slice(1, 3), 16) / 255;
      const g = parseInt(hex.slice(3, 5), 16) / 255;
      const b = parseInt(hex.slice(5, 7), 16) / 255;
      const a = hex.length === 9 ? parseInt(hex.slice(7, 9), 16) / 255 : 1;
      return { r, g, b, a, hex };
    }
    return undefined;
  }
  const rec = asRecord(raw);
  if (!rec) {
    return undefined;
  }
  const r = asNumber(rec.r);
  const g = asNumber(rec.g);
  const b = asNumber(rec.b);
  if (r === undefined || g === undefined || b === undefined) {
    return undefined;
  }
  const a = asNumber(rec.a);
  return { r, g, b, a, hex: rgbaToHex({ r, g, b, a }) };
}

function normalizeGeometry(rec: Record<string, unknown>): DesignGeometry | undefined {
  const box = asRecord(rec.absoluteBoundingBox) ?? asRecord(rec.boundingBox) ?? rec;
  const x = asNumber(box.x) ?? asNumber(rec.x);
  const y = asNumber(box.y) ?? asNumber(rec.y);
  const width = asNumber(box.width) ?? asNumber(rec.width);
  const height = asNumber(box.height) ?? asNumber(rec.height);
  const rotation = asNumber(rec.rotation);
  const opacity = asNumber(rec.opacity);

  if (
    x === undefined &&
    y === undefined &&
    width === undefined &&
    height === undefined &&
    rotation === undefined &&
    opacity === undefined
  ) {
    return undefined;
  }
  return { x, y, width, height, rotation, opacity };
}

function normalizeLayout(rec: Record<string, unknown>): DesignLayout | undefined {
  const layoutRec = asRecord(rec.autoLayout) ?? asRecord(rec.layout) ?? rec;
  const layoutModeRaw = (
    asString(rec.layoutMode) ??
    asString(layoutRec.layoutMode) ??
    asString(layoutRec.direction)
  )?.toUpperCase();
  const layoutMode =
    layoutModeRaw === "HORIZONTAL" ||
    layoutModeRaw === "VERTICAL" ||
    layoutModeRaw === "NONE" ||
    layoutModeRaw === "ROW" ||
    layoutModeRaw === "COLUMN"
      ? layoutModeRaw === "ROW"
        ? "HORIZONTAL"
        : layoutModeRaw === "COLUMN"
          ? "VERTICAL"
          : layoutModeRaw
      : undefined;

  const padRec = asRecord(layoutRec.padding);
  const paddingTop = asNumber(rec.paddingTop) ?? asNumber(layoutRec.paddingTop) ?? asNumber(padRec?.top);
  const paddingRight = asNumber(rec.paddingRight) ?? asNumber(layoutRec.paddingRight) ?? asNumber(padRec?.right);
  const paddingBottom = asNumber(rec.paddingBottom) ?? asNumber(layoutRec.paddingBottom) ?? asNumber(padRec?.bottom);
  const paddingLeft = asNumber(rec.paddingLeft) ?? asNumber(layoutRec.paddingLeft) ?? asNumber(padRec?.left);
  const hasPadding =
    paddingTop !== undefined ||
    paddingRight !== undefined ||
    paddingBottom !== undefined ||
    paddingLeft !== undefined;

  const itemSpacing =
    asNumber(rec.itemSpacing) ?? asNumber(layoutRec.itemSpacing) ?? asNumber(layoutRec.gap);
  const primaryAxisAlign = (
    asString(rec.primaryAxisAlignItems) ??
    asString(rec.primaryAxisAlign) ??
    asString(layoutRec.primaryAxisAlign)
  )?.toUpperCase();
  const counterAxisAlign = (
    asString(rec.counterAxisAlignItems) ??
    asString(rec.counterAxisAlign) ??
    asString(layoutRec.counterAxisAlign)
  )?.toUpperCase();
  const constraintsRec = asRecord(rec.constraints);

  if (
    !layoutMode &&
    !hasPadding &&
    itemSpacing === undefined &&
    !primaryAxisAlign &&
    !counterAxisAlign &&
    !constraintsRec
  ) {
    return undefined;
  }

  return {
    layoutMode,
    primaryAxisAlign,
    counterAxisAlign,
    itemSpacing,
    padding: hasPadding
      ? { top: paddingTop, right: paddingRight, bottom: paddingBottom, left: paddingLeft }
      : undefined,
    constraints: constraintsRec
      ? {
          horizontal: asString(constraintsRec.horizontal),
          vertical: asString(constraintsRec.vertical),
        }
      : undefined,
  };
}

function normalizeFills(raw: unknown): DesignFill[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const fills: DesignFill[] = [];
  for (const item of raw) {
    const rec = asRecord(item);
    if (!rec) {
      continue;
    }
    fills.push({
      type: (asString(rec.type) ?? "SOLID").toUpperCase(),
      color: normalizeColor(rec.color),
      opacity: asNumber(rec.opacity),
      visible: typeof rec.visible === "boolean" ? rec.visible : undefined,
    });
  }
  return fills.length > 0 ? fills : undefined;
}

function normalizeStrokes(raw: unknown, strokeWeight?: number): DesignStroke[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const strokes: DesignStroke[] = [];
  for (const item of raw) {
    const rec = asRecord(item);
    if (!rec) {
      continue;
    }
    strokes.push({
      type: (asString(rec.type) ?? "SOLID").toUpperCase(),
      color: normalizeColor(rec.color),
      weight: asNumber(rec.weight) ?? strokeWeight,
      visible: typeof rec.visible === "boolean" ? rec.visible : undefined,
    });
  }
  return strokes.length > 0 ? strokes : undefined;
}

function normalizeEffects(raw: unknown): DesignEffect[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const effects: DesignEffect[] = [];
  for (const item of raw) {
    const rec = asRecord(item);
    if (!rec) {
      continue;
    }
    const offsetRec = asRecord(rec.offset);
    effects.push({
      type: (asString(rec.type) ?? "EFFECT").toUpperCase(),
      radius: asNumber(rec.radius),
      color: normalizeColor(rec.color),
      offset:
        offsetRec && asNumber(offsetRec.x) !== undefined && asNumber(offsetRec.y) !== undefined
          ? { x: asNumber(offsetRec.x)!, y: asNumber(offsetRec.y)! }
          : undefined,
      visible: typeof rec.visible === "boolean" ? rec.visible : undefined,
    });
  }
  return effects.length > 0 ? effects : undefined;
}

function normalizeTypography(rec: Record<string, unknown>): DesignTypography | undefined {
  const styleRec = asRecord(rec.style) ?? rec;
  const fontName = asRecord(styleRec.fontName);
  const fontFamily = asString(styleRec.fontFamily) ?? asString(fontName?.family);
  const fontSize = asNumber(styleRec.fontSize);
  const fontWeight =
    asNumber(styleRec.fontWeight) ?? asString(styleRec.fontWeight) ?? asString(fontName?.style);
  const lineHeight =
    asNumber(styleRec.lineHeightPx) ??
    asNumber(styleRec.lineHeight) ??
    asString(styleRec.lineHeight);
  const letterSpacing = asNumber(styleRec.letterSpacing);
  const textAlignHorizontal = asString(styleRec.textAlignHorizontal);

  if (
    !fontFamily &&
    fontSize === undefined &&
    fontWeight === undefined &&
    lineHeight === undefined &&
    letterSpacing === undefined &&
    !textAlignHorizontal
  ) {
    return undefined;
  }

  return {
    fontFamily,
    fontSize,
    fontWeight,
    lineHeight,
    letterSpacing,
    textAlignHorizontal,
  };
}

function normalizeCornerRadius(
  rec: Record<string, unknown>,
): number | [number, number, number, number] | undefined {
  const uniform = asNumber(rec.cornerRadius);
  if (uniform !== undefined) {
    return uniform;
  }
  if (
    Array.isArray(rec.rectangleCornerRadii) &&
    rec.rectangleCornerRadii.length === 4 &&
    rec.rectangleCornerRadii.every((v) => typeof v === "number")
  ) {
    return rec.rectangleCornerRadii as [number, number, number, number];
  }
  return undefined;
}

export function normalizeDesignNode(raw: unknown, parentId?: string): DesignNode {
  const rawRec = asRecord(raw) ?? {};
  const explicitRec = asRecord(rawRec.explicit);
  const derivedRec = asRecord(rawRec.derived);
  const rec: Record<string, unknown> = explicitRec
    ? {
        ...explicitRec,
        ...(derivedRec?.absoluteBounds ? { absoluteBoundingBox: derivedRec.absoluteBounds } : {}),
        ...(derivedRec?.rotation !== undefined ? { rotation: derivedRec.rotation } : {}),
        id: rawRec.id ?? explicitRec.id,
        name: rawRec.name ?? explicitRec.name,
        type: rawRec.type ?? explicitRec.type,
        children: rawRec.children ?? explicitRec.children,
        childCount: rawRec.childCount ?? explicitRec.childCount,
      }
    : rawRec;

  const id = asId(rec.id) ?? "unknown";
  const name = asString(rec.name) ?? id;
  const type = (asString(rec.type) ?? "UNKNOWN").toUpperCase();

  const rawChildren = Array.isArray(rec.children) ? rec.children : [];
  const children = rawChildren.map((child) => normalizeDesignNode(child, id));
  const childIds =
    children.length > 0
      ? children.map((c) => c.id)
      : Array.isArray(rec.childIds)
        ? rec.childIds.filter((v): v is string => typeof v === "string")
        : [];

  const childCount = asNumber(rec.childCount);
  const hasMoreChildren =
    typeof rec.hasMoreChildren === "boolean"
      ? rec.hasMoreChildren
      : childCount !== undefined && childCount > children.length;

  const boundVars = asRecord(rec.boundVariables) ?? asRecord(rawRec.tokens);
  const variableBindings: Record<string, string> | undefined = boundVars
    ? Object.fromEntries(
        Object.entries(boundVars).map(([k, v]) => [
          k,
          typeof v === "string" ? v : JSON.stringify(v),
        ]),
      )
    : undefined;

  const rawUnsupported = Array.isArray(rawRec.unsupported) ? rawRec.unsupported : undefined;
  const unsupportedProperties = rawUnsupported
    ? rawUnsupported
        .map((u) => {
          const uRec = asRecord(u);
          return uRec ? `${asString(uRec.property) ?? "unknown"} (${asString(uRec.why) ?? ""})` : asString(u);
        })
        .filter((s): s is string => Boolean(s))
    : undefined;

  const stylesRec = asRecord(rec.styles);
  const styleBindings: Record<string, string> | undefined = stylesRec
    ? Object.fromEntries(
        Object.entries(stylesRec)
          .filter(([, v]) => typeof v === "string")
          .map(([k, v]) => [k, v as string]),
      )
    : undefined;

  const rawReactions = Array.isArray(rec.interactions)
    ? rec.interactions
    : Array.isArray(rec.reactions)
      ? rec.reactions
      : undefined;
  const reactions: DesignReaction[] = [];
  if (rawReactions) {
    for (const r of rawReactions) {
      const rRec = asRecord(r);
      if (!rRec) continue;
      const actionRec =
        asRecord(rRec.action) ??
        (Array.isArray(rRec.actions) ? asRecord(rRec.actions[0]) : undefined);
      const triggerRec = asRecord(rRec.trigger);
      const destId =
        asId(actionRec?.dest) ??
        asId(rRec.dest) ??
        asId(actionRec?.destinationId) ??
        asId(rRec.destinationId) ??
        asId(rRec.destination);
      if (destId) {
        reactions.push({
          trigger: asString(triggerRec?.type) ?? asString(rRec.trigger),
          action: asString(actionRec?.type) ?? asString(rRec.action),
          destinationId: destId,
        });
      }
    }
  }
  const transitionId = asId(rec.transitionNodeID);
  if (transitionId && reactions.length === 0) {
    reactions.push({ trigger: "ON_CLICK", action: "NAVIGATE", destinationId: transitionId });
  }

  return {
    id,
    name,
    type,
    parentId: asString(rec.parentId) ?? parentId,
    children,
    childIds,
    geometry: normalizeGeometry(rec),
    layout: normalizeLayout(rec),
    fills: normalizeFills(rec.fills),
    strokes: normalizeStrokes(rec.strokes, asNumber(rec.strokeWeight)),
    effects: normalizeEffects(rec.effects),
    cornerRadius: normalizeCornerRadius(rec),
    opacity: asNumber(rec.opacity),
    characters: asString(rec.characters) ?? asString(rec.text),
    typography: type === "TEXT" || rec.style || rec.fontSize !== undefined || rec.fontFamily !== undefined ? normalizeTypography(rec) : undefined,
    componentId: asString(rec.componentId),
    componentName: asString(rec.componentName),
    variableBindings,
    styleBindings,
    unsupportedProperties,
    devStatus: asString(rec.devStatus),
    reactions: reactions.length > 0 ? reactions : undefined,
    hasMoreChildren,
  };
}

function indexNodes(nodes: DesignNode[], map: Record<string, DesignNode> = {}): Record<string, DesignNode> {
  for (const node of nodes) {
    map[node.id] = node;
    if (node.children.length > 0) {
      indexNodes(node.children, map);
    }
  }
  return map;
}

/**
 * Adapts FigCraft MCP tool calls into pure domain models.
 */
function toProviderId(nodeId: string): string | number {
  return /^\d+$/.test(nodeId) ? Number(nodeId) : nodeId;
}

export class ProviderToolAdapter implements DesignProvider {
  constructor(
    private readonly client: McpClientLike,
    private readonly availableTools: string[] = [],
  ) {}

  private isStorytold(): boolean {
    return (
      this.availableTools.includes("design_context") ||
      this.availableTools.includes("inspect_document")
    );
  }

  public async getDesignSystem(): Promise<DesignSystemSummary> {
    if (!this.isStorytold()) {
      const vars = await this.listTokens().catch(() => []);
      return { variables: vars, styles: [], fonts: [] };
    }
    const res = await this.client.callTool("design_context", { scope: "page", depth: 1 });
    const payload = asRecord(extractPayload(res)) ?? {};

    const varsRec = asRecord(payload.variables);
    const variables: TokenRef[] = varsRec
      ? Object.entries(varsRec).map(([id, rawVar]) => {
          const v = asRecord(rawVar) ?? {};
          return {
            name: asString(v.name) ?? id,
            value: v.resolved ?? v.value ?? v.modes,
            type: asString(v.type),
            path: asString(v.collection),
          };
        })
      : [];

    const stylesRec = asRecord(payload.styles);
    const styles: DesignStyleRef[] = stylesRec
      ? Object.entries(stylesRec).map(([id, rawStyle]) => {
          const s = asRecord(rawStyle) ?? {};
          return {
            id,
            name: asString(s.name) ?? id,
            type: asString(s.type),
          };
        })
      : [];

    const rawFonts = Array.isArray(payload.fonts) ? payload.fonts : [];
    const fonts = rawFonts
      .map((f) => asRecord(f))
      .filter((f): f is Record<string, unknown> => Boolean(f))
      .map((f) => ({
        family: asString(f.family) ?? "unknown",
        styles: Array.isArray(f.styles)
          ? f.styles.filter((s): s is string => typeof s === "string")
          : [],
        installed: typeof f.installed === "boolean" ? f.installed : undefined,
      }));

    return { variables, styles, fonts };
  }

  public async openFile(filePath: string): Promise<void> {
    await this.client.callTool("open_file", { path: filePath });
  }

  public async listComments(
    filter: "all" | "open" | "resolved" = "open",
  ): Promise<DesignComment[]> {
    const res = await this.client.callTool("run_command", {
      command: "comment.list",
      params: { page: "all", filter },
    });
    const payload = extractPayload(res);
    const rec = asRecord(payload);
    const rawThreads = Array.isArray(payload)
      ? payload
      : Array.isArray(rec?.comments)
        ? (rec?.comments as unknown[])
        : Array.isArray(rec?.threads)
          ? (rec?.threads as unknown[])
          : [];

    return rawThreads
      .map((item) => asRecord(item))
      .filter((t): t is Record<string, unknown> => Boolean(t))
      .map((t) => {
        const rawReplies = Array.isArray(t.replies) ? t.replies : [];
        return {
          id: asId(t.id) ?? "unknown",
          text: asString(t.text) ?? "",
          author: asString(t.author),
          agent: typeof t.agent === "boolean" ? t.agent : undefined,
          resolved: typeof t.resolved === "boolean" ? t.resolved : undefined,
          frameId: asId(t.frame),
          frameName: asString(t.frameName),
          pageName: asString(t.pageName),
          replies: rawReplies
            .map((r) => asRecord(r))
            .filter((r): r is Record<string, unknown> => Boolean(r))
            .map((r) => ({
              author: asString(r.author),
              text: asString(r.text) ?? "",
              agent: typeof r.agent === "boolean" ? r.agent : undefined,
            })),
        };
      });
  }

  public async addComment(node: DesignNode, text: string): Promise<void> {
    await this.client.callTool("run_command", {
      command: "comment.add",
      params: {
        x: node.geometry?.x ?? 0,
        y: node.geometry?.y ?? 0,
        text,
        anchor: toProviderId(node.id),
      },
    });
  }

  public async replyComment(commentId: string, text: string): Promise<void> {
    await this.client.callTool("run_command", {
      command: "comment.reply",
      params: { id: toProviderId(commentId), text },
    });
  }

  public async resolveComment(commentId: string, resolved = true): Promise<void> {
    await this.client.callTool("run_command", {
      command: "comment.resolve",
      params: { id: toProviderId(commentId), resolved },
    });
  }

  public async compareDesign(
    nodeId: string,
    imagePath: string,
  ): Promise<DesignCompareResult> {
    const res = await this.client.callTool("compare_design", {
      id: toProviderId(nodeId),
      image: imagePath,
    });
    const payload = asRecord(extractPayload(res)) ?? {};
    const captureRec = asRecord(payload.capture);
    const rawDiffs = Array.isArray(payload.differences) ? payload.differences : [];
    const differences: DesignDiffItem[] = rawDiffs
      .map((d) => asRecord(d))
      .filter((d): d is Record<string, unknown> => Boolean(d))
      .map((d) => {
        const offsetRec = asRecord(d.offset);
        return {
          id: asId(d.id) ?? "unknown",
          name: asString(d.name) ?? "layer",
          type: asString(d.type) ?? "UNKNOWN",
          kind: asString(d.kind) ?? "content",
          percent: asNumber(d.percent),
          offset: offsetRec
            ? { x: asNumber(offsetRec.x), y: asNumber(offsetRec.y) }
            : undefined,
          note: asString(d.note),
        };
      });

    return {
      changedPercent: asNumber(payload.changedPercent) ?? 0,
      total: asNumber(payload.total) ?? differences.length,
      sameSize: typeof captureRec?.sameSize === "boolean" ? captureRec.sameSize : undefined,
      differences,
    };
  }

  public async getPages(options?: {
    maxDepth?: number;
    maxNodes?: number;
  }): Promise<DesignPage[]> {
    if (!this.isStorytold()) {
      return [await this.getCurrentPage(options)];
    }

    if (this.availableTools.includes("inspect_document")) {
      const docRes = await this.client.callTool("inspect_document", {
        depth: options?.maxDepth ?? 3,
        allPages: true,
      });
      const docPayload = asRecord(extractPayload(docRes)) ?? {};
      const rawPages = Array.isArray(docPayload.pages)
        ? docPayload.pages
        : Array.isArray(asRecord(docPayload.document)?.children)
          ? (asRecord(docPayload.document)!.children as unknown[])
          : [];
      if (rawPages.length > 0) {
        return rawPages.map((p) => {
          const pageNode = normalizeDesignNode(p);
          return {
            id: pageNode.id,
            name: pageNode.name,
            rootNodes: pageNode.children,
          };
        });
      }
    }

    const res = await this.client.callTool("design_context", {
      scope: "document",
      ...(options?.maxDepth !== undefined ? { depth: options.maxDepth } : {}),
      ...(options?.maxNodes !== undefined ? { maxNodes: options.maxNodes } : {}),
    });
    const payload = asRecord(extractPayload(res)) ?? {};
    const docRec = asRecord(payload.document);
    const pageRec = asRecord(docRec?.page) ?? docRec;
    const rawNodes = Array.isArray(payload.nodes) ? payload.nodes : [];
    const normalized = rawNodes.map((n) => normalizeDesignNode(n));

    const pageNodes = normalized.filter((n) => n.type === "PAGE" || n.type === "CANVAS");
    if (pageNodes.length > 0) {
      return pageNodes.map((p) => ({
        id: p.id,
        name: p.name,
        rootNodes: p.children,
      }));
    }

    return [
      {
        id: asId(pageRec?.id) ?? "page",
        name: asString(pageRec?.name) ?? asString(docRec?.name) ?? "Current Page",
        rootNodes: normalized,
      },
    ];
  }

  public async getCurrentPage(options?: {
    maxDepth?: number;
    maxNodes?: number;
  }): Promise<DesignPage> {
    if (this.isStorytold()) {
      const res = await this.client.callTool("design_context", {
        scope: "page",
        ...(options?.maxDepth !== undefined ? { depth: options.maxDepth } : {}),
        ...(options?.maxNodes !== undefined ? { maxNodes: options.maxNodes } : {}),
      });
      const payload = asRecord(extractPayload(res)) ?? {};
      const docRec = asRecord(payload.document);
      const pageRec = asRecord(docRec?.page) ?? docRec;
      const id = asString(pageRec?.id) ?? "page";
      const name = asString(pageRec?.name) ?? asString(docRec?.name) ?? "Current Page";
      const rawNodes = Array.isArray(payload.nodes) ? payload.nodes : [];
      return {
        id,
        name,
        rootNodes: rawNodes.map((n) => normalizeDesignNode(n, id)),
      };
    }

    const res = await this.client.callTool("get_current_page", {
      ...(options?.maxDepth !== undefined ? { maxDepth: options.maxDepth } : {}),
      ...(options?.maxNodes !== undefined ? { maxNodes: options.maxNodes } : {}),
    });
    const payload = asRecord(extractPayload(res)) ?? {};
    const pageRec = asRecord(payload.page) ?? payload;

    const id = asString(pageRec.id) ?? asString(payload.pageId) ?? "page";
    const name = asString(pageRec.name) ?? asString(payload.pageName) ?? "Current Page";
    const rawChildren = Array.isArray(pageRec.children)
      ? pageRec.children
      : Array.isArray(payload.nodes)
        ? payload.nodes
        : [];

    const rootNodes = rawChildren.map((n) => normalizeDesignNode(n, id));
    return { id, name, rootNodes };
  }

  public async getSelection(): Promise<DesignSelection> {
    if (this.isStorytold()) {
      const res = await this.client.callTool("design_context", { scope: "selection" });
      const payload = asRecord(extractPayload(res)) ?? {};
      const rawNodes = Array.isArray(payload.nodes) ? payload.nodes : [];
      const nodes = rawNodes.map((n) => normalizeDesignNode(n));
      return { nodeIds: nodes.map((n) => n.id), nodes };
    }

    const res = await this.client.callTool("get_selection", {});
    const payload = extractPayload(res);
    const rec = asRecord(payload);

    const rawNodes = Array.isArray(payload)
      ? payload
      : Array.isArray(rec?.selection)
        ? (rec?.selection as unknown[])
        : Array.isArray(rec?.nodes)
          ? (rec?.nodes as unknown[])
          : [];

    const nodes = rawNodes.map((n) => normalizeDesignNode(n));
    return {
      nodeIds: nodes.map((n) => n.id),
      nodes,
    };
  }

  public async getNode(
    nodeId: string,
    options?: { detail?: string; maxDepth?: number },
  ): Promise<DesignNode> {
    if (this.isStorytold()) {
      const ctxRes = await this.client.callTool("design_context", {
        ids: [toProviderId(nodeId)],
        depth: options?.maxDepth ?? 10,
      });
      const ctxPayload = asRecord(extractPayload(ctxRes)) ?? {};
      const ctxNodes = Array.isArray(ctxPayload.nodes) ? ctxPayload.nodes : [];
      if (ctxNodes.length > 0) {
        return normalizeDesignNode(ctxNodes[0]);
      }
      const res = await this.client.callTool("get_node", {
        id: toProviderId(nodeId),
        ...(options?.maxDepth !== undefined ? { depth: options.maxDepth } : {}),
      });
      const payload = asRecord(extractPayload(res)) ?? {};
      return normalizeDesignNode(payload.node ?? payload);
    }

    const res = await this.client.callTool("nodes", {
      action: "get",
      nodeId,
      ...(options?.detail ? { detail: options.detail } : {}),
      ...(options?.maxDepth !== undefined ? { maxDepth: options.maxDepth } : {}),
    });
    const payload = asRecord(extractPayload(res)) ?? {};
    const rawNode = payload.node ?? payload;
    return normalizeDesignNode(rawNode);
  }

  public async getDesignContext(rootId: string, framework?: string): Promise<DesignContext> {
    if (this.isStorytold()) {
      const res = await this.client.callTool("design_context", { ids: [toProviderId(rootId)] });
      const payload = asRecord(extractPayload(res)) ?? {};
      const rawNodes = Array.isArray(payload.nodes) ? payload.nodes : [];
      const nodes = rawNodes.map((n) => normalizeDesignNode(n));
      const varsRec = asRecord(payload.variables);
      const variables: TokenRef[] = varsRec
        ? Object.entries(varsRec).map(([id, rawVar]) => {
            const v = asRecord(rawVar) ?? {};
            return {
              name: asString(v.name) ?? id,
              value: v.resolved ?? v.value ?? v.modes,
              type: asString(v.type),
              path: asString(v.collection),
            };
          })
        : [];
      return {
        selection: { nodeIds: nodes.map((n) => n.id), nodes },
        nodesById: indexNodes(nodes),
        variables,
        styles: [],
        components: [],
      };
    }

    const res = await this.client.callTool("get_design_context", {
      nodeId: rootId,
      ...(framework ? { framework } : {}),
    });
    const payload = asRecord(extractPayload(res)) ?? {};
    const rawRoot = payload.node ?? payload.root ?? payload.tree;
    const rootNode = rawRoot ? normalizeDesignNode(rawRoot) : undefined;
    const nodesById = rootNode ? indexNodes([rootNode]) : {};

    const rawVars = Array.isArray(payload.variables) ? payload.variables : [];
    const variables: TokenRef[] = rawVars
      .map((v) => asRecord(v))
      .filter((v): v is Record<string, unknown> => Boolean(v))
      .map((v) => ({
        name: asString(v.name) ?? asString(v.id) ?? "token",
        value: v.value,
        type: asString(v.type),
        path: asString(v.path),
      }));

    const rawStyles = Array.isArray(payload.styles) ? payload.styles : [];
    const styles = rawStyles
      .map((s) => asRecord(s))
      .filter((s): s is Record<string, unknown> => Boolean(s))
      .map((s) => ({
        id: asString(s.id) ?? "",
        name: asString(s.name) ?? "",
        type: asString(s.type),
      }));

    const rawComponents = Array.isArray(payload.components) ? payload.components : [];
    const components = rawComponents
      .map((c) => asRecord(c))
      .filter((c): c is Record<string, unknown> => Boolean(c))
      .map((c) => ({
        id: asString(c.id) ?? "",
        name: asString(c.name) ?? "",
      }));

    return {
      selection: {
        nodeIds: rootNode ? [rootNode.id] : [],
        nodes: rootNode ? [rootNode] : [],
      },
      nodesById,
      variables,
      styles,
      components,
    };
  }

  public async listTokens(filePath?: string): Promise<TokenRef[]> {
    if (this.isStorytold()) {
      const ds = await this.getDesignSystem();
      return ds.variables;
    }

    const res = await this.client.callTool("list_tokens", {
      ...(filePath ? { filePath } : {}),
    });
    const payload = extractPayload(res);
    const rec = asRecord(payload);
    const rawTokens = Array.isArray(payload)
      ? payload
      : Array.isArray(rec?.tokens)
        ? (rec?.tokens as unknown[])
        : [];

    return rawTokens
      .map((t) => asRecord(t))
      .filter((t): t is Record<string, unknown> => Boolean(t))
      .map((t) => ({
        name: asString(t.name) ?? "token",
        value: t.value,
        type: asString(t.type),
        path: asString(t.path),
      }));
  }

  public async exportImage(
    nodeId: string,
    format: AssetFormat = "PNG",
    scale = 2,
  ): Promise<{ format: AssetFormat; base64: string }> {
    const res = this.isStorytold()
      ? await this.client.callTool("export", {
          ids: [toProviderId(nodeId)],
          format: format.toLowerCase(),
          scale,
        })
      : await this.client.callTool("export_image", {
          nodeId,
          format,
          scale,
        });
    const imagePart = res.content?.find((c) => c.type === "image");
    const imagePartData = imagePart && typeof imagePart.data === "string" ? imagePart.data : undefined;
    const payload = asRecord(extractPayload(res)) ?? {};
    const base64 =
      imagePartData ??
      asString(payload.base64) ??
      asString(payload.data) ??
      asString(payload.image) ??
      asString(payload.text) ??
      "";
    if (!base64) {
      throw new Error(`Provider did not return image data for node "${nodeId}".`);
    }
    return { format, base64 };
  }
}
