export interface CoreOptions {
  sessionId?: string;
  screenId?: string;
  registry?: ScopedToolRegistry;
}

export interface CoreEngine {
  readonly sessionId: string;
  readonly screenId: string;
  registerTool(name: string): void;
  registerActiveTools(tools: Iterable<CoreListedTool>): void;
  replaceActiveTools(tools: Iterable<CoreListedTool>): void;
  clearActiveTools(): void;
  setActiveScreen(screenId: string): void;
  listTools(): string[];
  toolsList(): ToolsListResponse;
  toolsCall(request: ToolsCallRequest): Promise<ToolsCallResponse>;
}

export type MaybePromise<T> = T | Promise<T>;

export interface CoreToolActionExecutionContext {
  sessionId: string;
  screenId: string;
  callId: string;
  name: string;
  arguments: unknown;
  actionType: string;
}

export interface CoreToolActionDefinition {
  type?: string;
  execute: (context: CoreToolActionExecutionContext) => MaybePromise<unknown>;
}

export interface CoreListedTool {
  name: string;
  description: string;
  inputSchema?: McpJsonSchemaSubset;
  action?: CoreToolActionDefinition;
}

export interface ToolsListItem {
  name: string;
  description: string;
  inputSchema: McpJsonSchemaSubset | null;
}

export interface ToolsListResponse {
  sessionId: string;
  screenId: string;
  tools: ToolsListItem[];
}

export interface ToolsCallRequest {
  sessionId: string;
  callId: string;
  name: string;
  arguments: unknown;
}

export interface ToolsCallResponse {
  sessionId: string;
  screenId: string;
  callId: string;
  name: string;
  action: McpToolActionContract;
  result: unknown;
}

export interface ToolScope {
  sessionId: string;
  screenId: string;
}

export interface ScopedToolRegistry {
  registerTools(scope: ToolScope, tools: Iterable<CoreListedTool>): void;
  replaceTools(scope: ToolScope, tools: Iterable<CoreListedTool>): void;
  clearScreen(scope: ToolScope): void;
  listTools(scope: ToolScope): ToolsListItem[];
  getTool(scope: ToolScope, name: string): CoreListedTool | null;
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
