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
  CoreBridgeTransport,
  CoreDirectTransportGuard,
  CoreEngine,
  CoreListedTool,
  CoreOptions,
  CoreTransportOperation,
  CoreToolsCallPolicy,
  CoreToolsCallPolicyDecision,
  ScopedToolRegistry,
  ToolScope,
  ToolsCallErrorCode,
  ToolsCallRequest,
  ToolsCallResponse,
  ToolsCallTransport,
  ToolsListResponse,
} from "./types";

const DEFAULT_ACTION_TYPE = "click";
const DIRECT_TOOLS_CALL_TRANSPORT: ToolsCallTransport = "direct";
const FALLBACK_TOOLS_CALL_ERROR_CALL_ID = "invalid-call-id";
const FALLBACK_TOOLS_CALL_ERROR_TOOL_NAME = "invalid-tool-name";
const TOOLS_CALL_ERROR_CODES = new Set<ToolsCallErrorCode>([
  "TOOL_NOT_FOUND",
  "INVALID_ARGUMENT",
  "TARGET_NOT_ACTIONABLE",
  "STALE_TOOL",
  "SESSION_MISMATCH",
  "ACTION_EXECUTION_FAILED",
  "POLICY_DENIED",
]);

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

function normalizeBridgeTransport(bridgeTransport: CoreBridgeTransport | undefined): CoreBridgeTransport | undefined {
  if (bridgeTransport === undefined) {
    return undefined;
  }

  if (!isPlainObject(bridgeTransport)) {
    throw new Error("bridgeTransport must be a plain object when provided.");
  }

  if (typeof bridgeTransport.toolsList !== "function") {
    throw new Error("bridgeTransport.toolsList must be a function.");
  }

  if (typeof bridgeTransport.toolsCall !== "function") {
    throw new Error("bridgeTransport.toolsCall must be a function.");
  }

  return bridgeTransport;
}

function isToolsCallErrorCode(value: unknown): value is ToolsCallErrorCode {
  return typeof value === "string" && TOOLS_CALL_ERROR_CODES.has(value as ToolsCallErrorCode);
}

function assertBridgeToolsCallResponse(response: ToolsCallResponse): void {
  if (!isPlainObject(response)) {
    throw new Error("Bridge tools/call response must be a plain object.");
  }

  if (typeof response.isError !== "boolean") {
    throw new Error("Bridge tools/call response isError must be a boolean.");
  }

  if (!response.isError) {
    return;
  }

  if (!isPlainObject(response.error)) {
    throw new Error("Bridge tools/call error response must include an error object.");
  }

  if (!isToolsCallErrorCode(response.error.code)) {
    throw new Error("Bridge tools/call error response must include a valid error.code.");
  }
}

function resolveToolsCallMetaErrorCode(response: ToolsCallResponse): ToolsCallResponse["_meta"]["errorCode"] {
  if (response.isError) {
    return response.error.code;
  }

  return null;
}

function resolveDurationMs(startedAtMs: number, endedAtMs: number = Date.now()): number {
  const elapsedMs = endedAtMs - startedAtMs;
  if (!Number.isFinite(elapsedMs)) {
    return 0;
  }

  return Math.max(0, Math.trunc(elapsedMs));
}

function withToolsCallResponseDuration(response: ToolsCallResponse, durationMs: number): ToolsCallResponse {
  return {
    ...response,
    _meta: {
      ...response._meta,
      durationMs,
    },
  };
}

function withToolsCallResponseTransport(
  response: ToolsCallResponse,
  transport: ToolsCallTransport,
): ToolsCallResponse {
  return {
    ...response,
    _meta: {
      errorCode: resolveToolsCallMetaErrorCode(response),
      transport,
      durationMs: 0,
    },
  };
}

class InMemoryCoreEngine implements CoreEngine {
  public readonly sessionId: string;
  public screenId: string;

  private readonly registry: ScopedToolRegistry;
  private readonly toolsCallPolicy?: CoreToolsCallPolicy;
  private readonly bridgeTransport?: CoreBridgeTransport;
  private readonly directTransportGuard?: CoreDirectTransportGuard;

  constructor(options: CoreOptions = {}) {
    this.sessionId = resolveScopeId(options.sessionId, DEFAULT_SCOPE_IDS.sessionId, "Session");
    this.screenId = resolveScopeId(options.screenId, DEFAULT_SCOPE_IDS.screenId, "Screen");
    this.registry = options.registry ?? createScopedToolRegistry();
    this.toolsCallPolicy = options.toolsCallPolicy;
    this.bridgeTransport = normalizeBridgeTransport(options.bridgeTransport);
    this.directTransportGuard = options.directTransportGuard;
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
    const scopeVersion = this.registry.getScopeVersion(scope);
    const transport = this.resolveTransport("tools/list", scope, scopeVersion);

    if (transport === "bridge" && this.bridgeTransport) {
      return this.bridgeTransport.toolsList({
        sessionId: scope.sessionId,
        screenId: scope.screenId,
        scopeVersion,
      });
    }

    return this.buildDirectToolsListResponse(scope, scopeVersion);
  }

  async toolsCall(request: ToolsCallRequest): Promise<ToolsCallResponse> {
    const startedAtMs = Date.now();
    const scope = this.currentScope();
    const scopeVersion = this.registry.getScopeVersion(scope);
    const transport = this.resolveTransport("tools/call", scope, scopeVersion, request);

    const withDuration = (response: ToolsCallResponse): ToolsCallResponse =>
      withToolsCallResponseDuration(response, resolveDurationMs(startedAtMs));

    if (transport === "bridge" && this.bridgeTransport) {
      return withDuration(await this.toolsCallWithBridge(scope, scopeVersion, request));
    }

    return withDuration(await this.toolsCallWithDirect(scope, scopeVersion, request));
  }

  private buildDirectToolsListResponse(scope: ToolScope, scopeVersion: number): ToolsListResponse {
    return {
      sessionId: scope.sessionId,
      screenId: scope.screenId,
      scopeVersion,
      tools: this.registry.listTools(scope),
    };
  }

  private resolveTransport(
    operation: CoreTransportOperation,
    scope: ToolScope,
    scopeVersion: number,
    request?: ToolsCallRequest,
  ): ToolsCallTransport {
    if (!this.bridgeTransport) {
      return DIRECT_TOOLS_CALL_TRANSPORT;
    }

    if (!this.directTransportGuard) {
      return DIRECT_TOOLS_CALL_TRANSPORT;
    }

    try {
      const directAvailable = this.directTransportGuard({
        sessionId: scope.sessionId,
        screenId: scope.screenId,
        scopeVersion,
        operation,
        request,
      });

      if (directAvailable === true) {
        return DIRECT_TOOLS_CALL_TRANSPORT;
      }

      return "bridge";
    } catch {
      return "bridge";
    }
  }

  private async toolsCallWithBridge(
    scope: ToolScope,
    scopeVersion: number,
    request: ToolsCallRequest,
  ): Promise<ToolsCallResponse> {
    const transport: ToolsCallTransport = "bridge";
    const bridgeTransport = this.bridgeTransport;
    if (!bridgeTransport) {
      return this.toolsCallWithDirect(scope, scopeVersion, request);
    }

    let normalizedRequest: ToolsCallRequest | null = null;
    try {
      try {
        normalizedRequest = normalizeToolsCallRequest(request);
      } catch (error) {
        throw toInvalidToolsCallRequestError(request, error);
      }

      const response = await bridgeTransport.toolsCall({
        sessionId: scope.sessionId,
        screenId: scope.screenId,
        scopeVersion,
        request: normalizedRequest,
      });
      assertBridgeToolsCallResponse(response);

      return withToolsCallResponseTransport(response, transport);
    } catch (error) {
      if (isStandardToolCallError(error)) {
        return error.toResponse(scope, transport);
      }

      const bridgeExecutionReason = `Bridge transport execution failed: ${
        error instanceof Error ? error.message : String(error)
      }`;

      return new ActionExecutionFailedToolCallError({
        callId: normalizedRequest?.callId ?? FALLBACK_TOOLS_CALL_ERROR_CALL_ID,
        toolName: normalizedRequest?.name ?? FALLBACK_TOOLS_CALL_ERROR_TOOL_NAME,
        reason: bridgeExecutionReason,
      }).toResponse(scope, transport);
    }
  }

  private async toolsCallWithDirect(
    scope: ToolScope,
    scopeVersion: number,
    request: ToolsCallRequest,
  ): Promise<ToolsCallResponse> {
    const transport: ToolsCallTransport = DIRECT_TOOLS_CALL_TRANSPORT;
    let normalizedRequest: ToolsCallRequest | null = null;

    try {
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
            durationMs: 0,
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

      const directExecutionReason = `Direct transport execution failed: ${
        error instanceof Error ? error.message : String(error)
      }`;

      return new ActionExecutionFailedToolCallError({
        callId: normalizedRequest?.callId ?? FALLBACK_TOOLS_CALL_ERROR_CALL_ID,
        toolName: normalizedRequest?.name ?? FALLBACK_TOOLS_CALL_ERROR_TOOL_NAME,
        reason: directExecutionReason,
      }).toResponse(scope, transport);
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
