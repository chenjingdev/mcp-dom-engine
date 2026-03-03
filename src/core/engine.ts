import { validateInputSchemaArguments } from "./input-schema-validator";
import { InvalidToolCallArgumentError } from "./tools-call-error";
import { createScopedToolRegistry, DEFAULT_SCOPE_IDS } from "./tool-registry";
import type {
  CoreEngine,
  CoreListedTool,
  CoreOptions,
  ScopedToolRegistry,
  ToolScope,
  ToolsCallRequest,
  ToolsCallResponse,
  ToolsListResponse,
} from "./types";

const DEFAULT_ACTION_TYPE = "click";

function resolveScopeId(
  value: string | undefined,
  fallbackValue: string,
  label: "Session" | "Screen",
): string {
  if (value === undefined) {
    return fallbackValue;
  }

  if (typeof value !== "string") {
    throw new Error(`${label} ID must be a string.`);
  }

  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`${label} ID must be a non-empty string.`);
  }

  return normalized;
}

function normalizeScreenId(screenId: string): string {
  if (typeof screenId !== "string") {
    throw new Error("Screen ID must be a string.");
  }

  const normalized = screenId.trim();
  if (!normalized) {
    throw new Error("Screen ID must be a non-empty string.");
  }

  return normalized;
}

function normalizeToolName(name: string): string {
  if (typeof name !== "string") {
    throw new Error("Tool name must be a string.");
  }

  const normalizedName = name.trim();
  if (!normalizedName) {
    throw new Error("Tool name must be a non-empty string.");
  }

  return normalizedName;
}

function normalizeCallId(callId: string): string {
  if (typeof callId !== "string") {
    throw new Error("tools/call callId must be a string.");
  }

  const normalized = callId.trim();
  if (!normalized) {
    throw new Error("tools/call callId must be a non-empty string.");
  }

  return normalized;
}

function normalizeRequestSessionId(sessionId: string): string {
  if (typeof sessionId !== "string") {
    throw new Error("tools/call sessionId must be a string.");
  }

  const normalized = sessionId.trim();
  if (!normalized) {
    throw new Error("tools/call sessionId must be a non-empty string.");
  }

  return normalized;
}

function normalizeActionType(actionType: string | undefined): string {
  if (actionType === undefined) {
    return DEFAULT_ACTION_TYPE;
  }

  if (typeof actionType !== "string") {
    throw new Error("Tool action type must be a string when provided.");
  }

  const normalized = actionType.trim();
  if (!normalized) {
    throw new Error("Tool action type must be a non-empty string when provided.");
  }

  return normalized;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function normalizeToolsCallRequest(request: ToolsCallRequest): ToolsCallRequest {
  if (!isPlainObject(request)) {
    throw new Error("tools/call request must be a plain object.");
  }

  const requestRecord = request;
  if (!Object.prototype.hasOwnProperty.call(requestRecord, "arguments")) {
    throw new Error("tools/call arguments field is required.");
  }
  if (requestRecord.arguments === undefined) {
    throw new Error("tools/call arguments field must not be undefined.");
  }

  return {
    sessionId: normalizeRequestSessionId(requestRecord.sessionId as string),
    callId: normalizeCallId(requestRecord.callId as string),
    name: normalizeToolName(requestRecord.name as string),
    arguments: requestRecord.arguments,
  };
}

class InMemoryCoreEngine implements CoreEngine {
  public readonly sessionId: string;
  public screenId: string;

  private readonly registry: ScopedToolRegistry;

  constructor(options: CoreOptions = {}) {
    this.sessionId = resolveScopeId(options.sessionId, DEFAULT_SCOPE_IDS.sessionId, "Session");
    this.screenId = resolveScopeId(options.screenId, DEFAULT_SCOPE_IDS.screenId, "Screen");
    this.registry = options.registry ?? createScopedToolRegistry();
  }

  registerTool(name: string): void {
    const normalizedName = normalizeToolName(name);

    this.registry.registerTools(this.currentScope(), [
      {
        name: normalizedName,
        description: normalizedName,
      },
    ]);
  }

  registerActiveTools(tools: Iterable<CoreListedTool>): void {
    this.registry.registerTools(this.currentScope(), tools);
  }

  replaceActiveTools(tools: Iterable<CoreListedTool>): void {
    this.registry.replaceTools(this.currentScope(), tools);
  }

  clearActiveTools(): void {
    this.registry.clearScreen(this.currentScope());
  }

  setActiveScreen(screenId: string): void {
    this.screenId = normalizeScreenId(screenId);
  }

  listTools(): string[] {
    return this.registry.listTools(this.currentScope()).map((tool) => tool.name);
  }

  toolsList(): ToolsListResponse {
    return {
      sessionId: this.sessionId,
      screenId: this.screenId,
      tools: this.registry.listTools(this.currentScope()),
    };
  }

  async toolsCall(request: ToolsCallRequest): Promise<ToolsCallResponse> {
    const normalizedRequest = normalizeToolsCallRequest(request);
    const scope = this.currentScope();

    if (normalizedRequest.sessionId !== this.sessionId) {
      throw new Error(
        `tools/call sessionId mismatch: expected "${this.sessionId}" but received "${normalizedRequest.sessionId}".`,
      );
    }

    const tool = this.registry.getTool(scope, normalizedRequest.name);
    if (!tool) {
      throw new Error(`Tool "${normalizedRequest.name}" is not registered on the active screen.`);
    }

    if (!tool.action) {
      throw new Error(`Tool "${normalizedRequest.name}" has no executable action definition.`);
    }

    const validationResult = validateInputSchemaArguments(tool.inputSchema, normalizedRequest.arguments);
    if (!validationResult.valid) {
      throw new InvalidToolCallArgumentError({
        callId: normalizedRequest.callId,
        toolName: tool.name,
        issues: validationResult.issues,
      });
    }

    const actionType = normalizeActionType(tool.action.type);
    const result = await tool.action.execute({
      sessionId: scope.sessionId,
      screenId: scope.screenId,
      callId: normalizedRequest.callId,
      name: tool.name,
      arguments: normalizedRequest.arguments,
      actionType,
    });

    return {
      sessionId: scope.sessionId,
      screenId: scope.screenId,
      callId: normalizedRequest.callId,
      name: tool.name,
      action: { type: actionType },
      result,
    };
  }

  private currentScope(): ToolScope {
    return {
      sessionId: this.sessionId,
      screenId: this.screenId,
    };
  }
}

export function createCoreEngine(options: CoreOptions = {}): CoreEngine {
  return new InMemoryCoreEngine(options);
}
