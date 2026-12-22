/**
 * Pure design domain models (no `vscode` imports per PD-001 / PD-007).
 */

export type DesignNodeType =
  | "DOCUMENT"
  | "PAGE"
  | "FRAME"
  | "GROUP"
  | "SECTION"
  | "TEXT"
  | "RECTANGLE"
  | "ELLIPSE"
  | "VECTOR"
  | "LINE"
  | "POLYGON"
  | "STAR"
  | "COMPONENT"
  | "COMPONENT_SET"
  | "INSTANCE"
  | (string & {});

export interface DesignGeometry {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  opacity?: number;
}

export interface DesignPadding {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

export interface DesignLayout {
  layoutMode?: "NONE" | "HORIZONTAL" | "VERTICAL";
  primaryAxisAlign?: string;
  counterAxisAlign?: string;
  itemSpacing?: number;
  padding?: DesignPadding;
  constraints?: {
    horizontal?: string;
    vertical?: string;
  };
}

export interface DesignColor {
  r: number;
  g: number;
  b: number;
  a?: number;
  hex?: string;
}

export interface DesignFill {
  type: string;
  color?: DesignColor;
  opacity?: number;
  visible?: boolean;
}

export interface DesignStroke {
  type: string;
  color?: DesignColor;
  weight?: number;
  visible?: boolean;
}

export interface DesignEffect {
  type: string;
  radius?: number;
  color?: DesignColor;
  offset?: { x: number; y: number };
  visible?: boolean;
}

export interface DesignTypography {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number | string;
  lineHeight?: number | string;
  letterSpacing?: number;
  textAlignHorizontal?: string;
}

export interface DesignReaction {
  trigger?: string;
  action?: string;
  destinationId?: string;
}

export interface DesignFontRef {
  family: string;
  styles: string[];
  installed?: boolean;
}

export interface DesignStyleRef {
  id: string;
  name: string;
  type?: string;
}

export interface DesignSystemSummary {
  variables: TokenRef[];
  styles: DesignStyleRef[];
  fonts: DesignFontRef[];
}

export interface DesignNode {
  id: string;
  name: string;
  type: DesignNodeType;
  parentId?: string;
  children: DesignNode[];
  childIds: string[];
  geometry?: DesignGeometry;
  layout?: DesignLayout;
  fills?: DesignFill[];
  strokes?: DesignStroke[];
  effects?: DesignEffect[];
  cornerRadius?: number | [number, number, number, number];
  opacity?: number;
  characters?: string;
  typography?: DesignTypography;
  componentId?: string;
  componentName?: string;
  variableBindings?: Record<string, string>;
  styleBindings?: Record<string, string>;
  unsupportedProperties?: string[];
  devStatus?: string;
  reactions?: DesignReaction[];
  hasMoreChildren?: boolean;
}

export interface DesignCommentReply {
  author?: string;
  text: string;
  agent?: boolean;
}

export interface DesignComment {
  id: string;
  text: string;
  author?: string;
  agent?: boolean;
  resolved?: boolean;
  frameId?: string;
  frameName?: string;
  pageName?: string;
  replies: DesignCommentReply[];
}

export interface DesignPage {
  id: string;
  name: string;
  rootNodes: DesignNode[];
}

export interface DesignSelection {
  nodeIds: string[];
  nodes: DesignNode[];
}

export interface TokenRef {
  name: string;
  value: unknown;
  type?: string;
  path?: string;
}

export interface DesignContext {
  page?: DesignPage;
  selection: DesignSelection;
  nodesById: Record<string, DesignNode>;
  variables: TokenRef[];
  styles: Array<{ id: string; name: string; type?: string }>;
  components: Array<{ id: string; name: string }>;
}
