export interface CoreOptions {
  sessionId?: string;
  screenId?: string;
  registry?: ScopedToolRegistry;
  toolsCallPolicy?: CoreToolsCallPolicy;
  bridgeTransport?: CoreBridgeTransport;
  directTransportGuard?: CoreDirectTransportGuard;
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

export type CoreTransportOperation = "tools/list" | "tools/call";

export interface CoreDirectTransportGuardContext {
  sessionId: string;
  screenId: string;
  scopeVersion: number;
  operation: CoreTransportOperation;
  request?: ToolsCallRequest;
}

export type CoreDirectTransportGuard = (context: CoreDirectTransportGuardContext) => boolean;

export interface BridgeToolsListContext {
  sessionId: string;
  screenId: string;
  scopeVersion: number;
}

export interface BridgeToolsCallContext {
  sessionId: string;
  screenId: string;
  scopeVersion: number;
  request: ToolsCallRequest;
}

export interface CoreBridgeTransport {
  toolsList: (context: BridgeToolsListContext) => ToolsListResponse;
  toolsCall: (context: BridgeToolsCallContext) => MaybePromise<ToolsCallResponse>;
}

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

export interface DomClickActionTarget {
  click: () => void;
}

export interface DomClickEquivalenceActionFactoryOptions {
  resolveTarget: () => DomClickActionTarget | null | undefined;
  readCount: () => MaybePromise<number>;
  waitForCountUpdate?: () => MaybePromise<void>;
  targetLabel?: string;
}

export interface DomClickEquivalenceActionResult {
  beforeCount: number;
  afterCount: number;
  increment: number;
}

export interface CoreToolsCallPolicyContext {
  sessionId: string;
  screenId: string;
  callId: string;
  name: string;
  arguments: unknown;
  actionType: string;
}

export interface CoreToolsCallPolicyDecision {
  allowed: boolean;
  reason?: string;
}

export type CoreToolsCallPolicy = (
  context: CoreToolsCallPolicyContext,
) => MaybePromise<CoreToolsCallPolicyDecision>;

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
  scopeVersion: number;
  tools: ToolsListItem[];
}

export interface ToolsCallRequest {
  sessionId: string;
  callId: string;
  name: string;
  arguments: unknown;
  scopeVersion: number;
}

export type ToolsCallErrorCode =
  | "TOOL_NOT_FOUND"
  | "INVALID_ARGUMENT"
  | "TARGET_NOT_ACTIONABLE"
  | "STALE_TOOL"
  | "SESSION_MISMATCH"
  | "ACTION_EXECUTION_FAILED"
  | "POLICY_DENIED";

export type ToolsCallTransport = "direct" | "bridge";

export interface ToolsCallMessageContent {
  type: "text";
  text: string;
}

export interface ToolsCallErrorPayload {
  code: ToolsCallErrorCode;
  message: string;
  details: Record<string, unknown>;
}

export interface ToolsCallMeta {
  errorCode: ToolsCallErrorCode | null;
  transport: ToolsCallTransport;
  durationMs: number;
}

export interface ToolsCallSuccessResponse {
  sessionId: string;
  screenId: string;
  callId: string;
  name: string;
  isError: false;
  content: ToolsCallMessageContent[];
  error: null;
  _meta: ToolsCallMeta;
  action: McpToolActionContract;
  result: unknown;
}

export interface ToolsCallErrorResponse {
  sessionId: string;
  screenId: string;
  callId: string;
  name: string;
  isError: true;
  content: ToolsCallMessageContent[];
  error: ToolsCallErrorPayload;
  _meta: ToolsCallMeta;
}

export type ToolsCallResponse = ToolsCallSuccessResponse | ToolsCallErrorResponse;

export interface ToolScope {
  sessionId: string;
  screenId: string;
}

export interface ScopedToolRegistry {
  registerTools(scope: ToolScope, tools: Iterable<CoreListedTool>): number;
  replaceTools(scope: ToolScope, tools: Iterable<CoreListedTool>): number;
  clearScreen(scope: ToolScope): number;
  listTools(scope: ToolScope): ToolsListItem[];
  getTool(scope: ToolScope, name: string): CoreListedTool | null;
  getScopeVersion(scope: ToolScope): number;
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
