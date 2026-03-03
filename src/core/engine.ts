import { validateInputSchemaArguments } from "./input-schema-validator";
import {
  ActionExecutionFailedToolCallError,
  InvalidToolCallArgumentError,
  PolicyDeniedToolCallError,
  SessionMismatchToolCallError,
  StaleToolCallError,
  TargetNotActionableToolCallError,
  ToolNotFoundToolCallError,
  isStandardToolCallError,
} from "./tools-call-error";
import { createScopedToolRegistry, DEFAULT_SCOPE_IDS } from "./tool-registry";
import type {
  CoreEngine,
  CoreListedTool,
  CoreOptions,
  CoreToolsCallPolicy,
  CoreToolsCallPolicyDecision,
  ScopedToolRegistry,
  ToolScope,
  ToolsCallTransport,
  ToolsCallRequest,
  ToolsCallResponse,
  ToolsListResponse,
} from "./types";

const DEFAULT_ACTION_TYPE = "click";
const DEFAULT_TOOLS_CALL_TRANSPORT: ToolsCallTransport = "direct";
const FALLBACK_TOOLS_CALL_ERROR_CALL_ID = "invalid-call-id";
const FALLBACK_TOOLS_CALL_ERROR_TOOL_NAME = "invalid-tool-name";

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

function normalizeScopeVersion(scopeVersion: unknown): number {
  if (typeof scopeVersion !== "number" || !Number.isSafeInteger(scopeVersion) || scopeVersion < 0) {
    throw new Error("tools/call scopeVersion must be a non-negative integer when provided.");
  }

  return scopeVersion;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function normalizeToolsCallErrorIdentifier(value: unknown, fallback: string): string {
  if (typeof value !== "string") {
    return fallback;
  }

  const normalized = value.trim();
  return normalized || fallback;
}

function resolveToolsCallErrorIdentity(request: unknown): { callId: string; toolName: string } {
  if (!isPlainObject(request)) {
    return {
      callId: FALLBACK_TOOLS_CALL_ERROR_CALL_ID,
      toolName: FALLBACK_TOOLS_CALL_ERROR_TOOL_NAME,
    };
  }

  return {
    callId: normalizeToolsCallErrorIdentifier(request.callId, FALLBACK_TOOLS_CALL_ERROR_CALL_ID),
    toolName: normalizeToolsCallErrorIdentifier(request.name, FALLBACK_TOOLS_CALL_ERROR_TOOL_NAME),
  };
}

function toInvalidToolsCallRequestError(request: unknown, reason: unknown): InvalidToolCallArgumentError {
  const { callId, toolName } = resolveToolsCallErrorIdentity(request);
  const message = reason instanceof Error ? reason.message : String(reason);

  return new InvalidToolCallArgumentError({
    callId,
    toolName,
    issues: [
      {
        path: "$.request",
        message,
      },
    ],
  });
}

function normalizeToolsCallPolicyDecision(decision: CoreToolsCallPolicyDecision): CoreToolsCallPolicyDecision {
  if (!isPlainObject(decision)) {
    throw new Error("tools/call policy decision must be a plain object.");
  }

  if (typeof decision.allowed !== "boolean") {
    throw new Error("tools/call policy decision.allowed must be a boolean.");
  }

  if (decision.reason === undefined) {
    return {
      allowed: decision.allowed,
    };
  }

  if (typeof decision.reason !== "string") {
    throw new Error("tools/call policy decision.reason must be a string when provided.");
  }

  const normalizedReason = decision.reason.trim();
  if (!normalizedReason) {
    return {
      allowed: decision.allowed,
    };
  }

  return {
    allowed: decision.allowed,
    reason: normalizedReason,
  };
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
  if (!Object.prototype.hasOwnProperty.call(requestRecord, "scopeVersion")) {
    throw new Error("tools/call scopeVersion field is required.");
  }

  const scopeVersion = normalizeScopeVersion(requestRecord.scopeVersion);

  return {
    sessionId: normalizeRequestSessionId(requestRecord.sessionId as string),
    callId: normalizeCallId(requestRecord.callId as string),
    name: normalizeToolName(requestRecord.name as string),
    arguments: requestRecord.arguments,
    scopeVersion,
  };
}

function resolveToolsCallTransport(): ToolsCallTransport {
  return DEFAULT_TOOLS_CALL_TRANSPORT;
}

class InMemoryCoreEngine implements CoreEngine {
  public readonly sessionId: string;
  public screenId: string;

  private readonly registry: ScopedToolRegistry;
  private readonly toolsCallPolicy?: CoreToolsCallPolicy;

  constructor(options: CoreOptions = {}) {
    this.sessionId = resolveScopeId(options.sessionId, DEFAULT_SCOPE_IDS.sessionId, "Session");
    this.screenId = resolveScopeId(options.screenId, DEFAULT_SCOPE_IDS.screenId, "Screen");
    this.registry = options.registry ?? createScopedToolRegistry();
    this.toolsCallPolicy = options.toolsCallPolicy;
  }

  registerTool(name: string): void {
    const normalizedName = normalizeToolName(name);

    this.registerActiveTools([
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
    const normalizedScreenId = normalizeScreenId(screenId);
    this.screenId = normalizedScreenId;
  }

  listTools(): string[] {
    return this.registry.listTools(this.currentScope()).map((tool) => tool.name);
  }

  toolsList(): ToolsListResponse {
    const scope = this.currentScope();
    return {
      sessionId: this.sessionId,
      screenId: this.screenId,
      scopeVersion: this.registry.getScopeVersion(scope),
      tools: this.registry.listTools(scope),
    };
  }

  async toolsCall(request: ToolsCallRequest): Promise<ToolsCallResponse> {
    const scope = this.currentScope();
    const scopeVersion = this.registry.getScopeVersion(scope);
    const transport = resolveToolsCallTransport();

    try {
      let normalizedRequest: ToolsCallRequest;
      try {
        normalizedRequest = normalizeToolsCallRequest(request);
      } catch (error) {
        throw toInvalidToolsCallRequestError(request, error);
      }

      if (normalizedRequest.sessionId !== this.sessionId) {
        throw new SessionMismatchToolCallError({
          callId: normalizedRequest.callId,
          toolName: normalizedRequest.name,
          expectedSessionId: this.sessionId,
          receivedSessionId: normalizedRequest.sessionId,
        });
      }

      if (normalizedRequest.scopeVersion !== scopeVersion) {
        throw new StaleToolCallError({
          callId: normalizedRequest.callId,
          toolName: normalizedRequest.name,
          requestedScopeVersion: normalizedRequest.scopeVersion,
          currentScopeVersion: scopeVersion,
        });
      }

      const tool = this.registry.getTool(scope, normalizedRequest.name);
      if (!tool) {
        throw new ToolNotFoundToolCallError({
          callId: normalizedRequest.callId,
          toolName: normalizedRequest.name,
        });
      }

      if (!tool.action) {
        throw new TargetNotActionableToolCallError({
          callId: normalizedRequest.callId,
          toolName: normalizedRequest.name,
        });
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

      if (this.toolsCallPolicy) {
        try {
          const policyDecision = normalizeToolsCallPolicyDecision(
            await this.toolsCallPolicy({
              sessionId: scope.sessionId,
              screenId: scope.screenId,
              callId: normalizedRequest.callId,
              name: tool.name,
              arguments: normalizedRequest.arguments,
              actionType,
            }),
          );

          if (!policyDecision.allowed) {
            throw new PolicyDeniedToolCallError({
              callId: normalizedRequest.callId,
              toolName: tool.name,
              reason: policyDecision.reason,
            });
          }
        } catch (error) {
          if (isStandardToolCallError(error)) {
            throw error;
          }

          throw new PolicyDeniedToolCallError({
            callId: normalizedRequest.callId,
            toolName: tool.name,
            reason: `Policy evaluation failed: ${error instanceof Error ? error.message : String(error)}`,
          });
        }
      }

      try {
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
          isError: false,
          content: [],
          error: null,
          _meta: {
            errorCode: null,
            transport,
          },
          action: { type: actionType },
          result,
        };
      } catch (error) {
        throw new ActionExecutionFailedToolCallError({
          callId: normalizedRequest.callId,
          toolName: tool.name,
          reason: error,
        });
      }
    } catch (error) {
      if (isStandardToolCallError(error)) {
        return error.toResponse(scope, transport);
      }

      throw error;
    }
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
