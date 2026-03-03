export interface CoreOptions {
  sessionId?: string;
}

export interface CoreEngine {
  readonly sessionId: string;
  registerTool(name: string): void;
  listTools(): string[];
}

export interface McpToolActionContract {
  type: string;
}

export interface McpToolContract {
  name: string;
  description: string;
  action: McpToolActionContract;
  inputSchema?: McpJsonSchemaSubset;
  resultSchema?: McpJsonSchemaSubset;
  meta: Record<string, string>;
}

export type McpMetaAttributes = Record<string, string | null | undefined>;
export type McpJsonSchemaSubset = boolean | Record<string, unknown>;

export type McpMetaContractErrorCode =
  | "MISSING_REQUIRED_FIELD"
  | "INVALID_JSON"
  | "INVALID_SCHEMA"
  | "RESERVED_META_KEY"
  | "DUPLICATE_TOOL_NAME";

export interface McpMetaContractError {
  code: McpMetaContractErrorCode;
  attribute: string;
  message: string;
}

export interface McpMetaContractValidationResult {
  valid: boolean;
  errors: McpMetaContractError[];
}

export interface McpMetaContractValidationContext {
  existingNames?: Iterable<string>;
}

export interface ParseMcpMetaContractOptions extends McpMetaContractValidationContext {}

export type ParseMcpMetaContractResult =
  | { ok: true; tool: McpToolContract }
  | { ok: false; errors: McpMetaContractError[] };
