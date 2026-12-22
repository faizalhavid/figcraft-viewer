export type PrerequisiteErrorCode =
  | "MISSING_SERVER_PATH"
  | "INVALID_SERVER_PATH"
  | "MISSING_SERVER_ENTRYPOINT"
  | "UNSUPPORTED_NODE_VERSION";

/**
 * Error thrown when an external prerequisite (Node >= 20, figcraft.serverPath,
 * or built MCP server entrypoint) is missing or invalid.
 */
export class PrerequisiteError extends Error {
  public readonly code: PrerequisiteErrorCode;

  constructor(code: PrerequisiteErrorCode, message: string) {
    super(message);
    this.name = "PrerequisiteError";
    this.code = code;
  }
}

/**
 * Error thrown when starting or communicating with the MCP stdio server fails.
 */
export class ConnectionError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ConnectionError";
  }
}

/**
 * Error thrown when a requested MCP tool or capability is unavailable on the server.
 */
export class CapabilityError extends Error {
  public readonly toolName: string;

  constructor(toolName: string, message?: string) {
    super(message ?? `Provider capability "${toolName}" is not available.`);
    this.name = "CapabilityError";
    this.toolName = toolName;
  }
}

/**
 * Error thrown when an MCP tool call fails or returns an error result.
 */
export class ProviderToolError extends Error {
  public readonly toolName: string;

  constructor(toolName: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ProviderToolError";
    this.toolName = toolName;
  }
}
