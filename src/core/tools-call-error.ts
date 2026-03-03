import type { InputSchemaValidationIssue } from "./input-schema-validator";
import type {
  ToolScope,
  ToolsCallErrorCode,
  ToolsCallErrorResponse,
  ToolsCallTransport,
} from "./types";

export interface InvalidToolCallArgumentErrorOptions {
  callId: string;
  toolName: string;
  issues: InputSchemaValidationIssue[];
}

export interface StaleToolCallErrorOptions {
  callId: string;
  toolName: string;
  requestedScopeVersion: number;
  currentScopeVersion: number;
}

export interface SessionMismatchToolCallErrorOptions {
  callId: string;
  toolName: string;
  expectedSessionId: string;
  receivedSessionId: string;
}

export interface ToolNotFoundToolCallErrorOptions {
  callId: string;
  toolName: string;
}

export interface TargetNotActionableToolCallErrorOptions {
  callId: string;
  toolName: string;
}

export interface ActionExecutionFailedToolCallErrorOptions {
  callId: string;
  toolName: string;
  reason: unknown;
}

export interface PolicyDeniedToolCallErrorOptions {
  callId: string;
  toolName: string;
  reason?: string;
}

function summarizeIssues(issues: InputSchemaValidationIssue[]): string {
  if (issues.length === 0) {
    return "No validation details available.";
  }

  return issues
    .map((issue) => `${issue.path}: ${issue.message}`)
    .join("; ");
}

interface StandardToolCallErrorOptions {
  callId: string;
  toolName: string;
  code: ToolsCallErrorCode;
  message: string;
  details: Record<string, unknown>;
  errorName: string;
}

function summarizeReason(reason: unknown): string {
  if (reason instanceof Error) {
    const normalized = reason.message.trim();
    return normalized || "Unknown execution failure.";
  }

  if (typeof reason === "string") {
    const normalized = reason.trim();
    return normalized || "Unknown execution failure.";
  }

  if (reason === undefined || reason === null) {
    return "Unknown execution failure.";
  }

  return String(reason);
}

abstract class StandardToolCallError extends Error {
  readonly code: ToolsCallErrorCode;
  readonly callId: string;
  readonly toolName: string;
  readonly details: Record<string, unknown>;

  protected constructor(options: StandardToolCallErrorOptions) {
    super(options.message);

    this.name = options.errorName;
    this.code = options.code;
    this.callId = options.callId;
    this.toolName = options.toolName;
    this.details = { ...options.details };
  }

  toResponse(scope: ToolScope, transport: ToolsCallTransport): ToolsCallErrorResponse {
    return {
      sessionId: scope.sessionId,
      screenId: scope.screenId,
      callId: this.callId,
      name: this.toolName,
      isError: true,
      content: [{ type: "text", text: this.message }],
      error: {
        code: this.code,
        message: this.message,
        details: { ...this.details },
      },
      _meta: {
        errorCode: this.code,
        transport,
        durationMs: 0,
      },
    };
  }
}

export class InvalidToolCallArgumentError extends StandardToolCallError {
  readonly code = "INVALID_ARGUMENT" as const;
  readonly issues: InputSchemaValidationIssue[];

  constructor(options: InvalidToolCallArgumentErrorOptions) {
    const message = `tools/call INVALID_ARGUMENT for callId "${options.callId}" and tool "${options.toolName}": ${summarizeIssues(options.issues)}`;
    super(
      {
        callId: options.callId,
        toolName: options.toolName,
        code: "INVALID_ARGUMENT",
        message,
        details: {
          issues: options.issues.map((issue) => ({ ...issue })),
        },
        errorName: "InvalidToolCallArgumentError",
      },
    );

    this.issues = options.issues.map((issue) => ({ ...issue }));
  }
}

export class StaleToolCallError extends StandardToolCallError {
  readonly code = "STALE_TOOL" as const;
  readonly requestedScopeVersion: number;
  readonly currentScopeVersion: number;

  constructor(options: StaleToolCallErrorOptions) {
    const message = `tools/call STALE_TOOL for callId "${options.callId}" and tool "${options.toolName}": requested scopeVersion ${options.requestedScopeVersion} but current scopeVersion is ${options.currentScopeVersion}.`;
    super(
      {
        callId: options.callId,
        toolName: options.toolName,
        code: "STALE_TOOL",
        message,
        details: {
          requestedScopeVersion: options.requestedScopeVersion,
          currentScopeVersion: options.currentScopeVersion,
        },
        errorName: "StaleToolCallError",
      },
    );

    this.requestedScopeVersion = options.requestedScopeVersion;
    this.currentScopeVersion = options.currentScopeVersion;
  }
}

export class SessionMismatchToolCallError extends StandardToolCallError {
  readonly code = "SESSION_MISMATCH" as const;
  readonly expectedSessionId: string;
  readonly receivedSessionId: string;

  constructor(options: SessionMismatchToolCallErrorOptions) {
    const message = `tools/call SESSION_MISMATCH for callId "${options.callId}" and tool "${options.toolName}": expected sessionId "${options.expectedSessionId}" but received "${options.receivedSessionId}".`;
    super({
      callId: options.callId,
      toolName: options.toolName,
      code: "SESSION_MISMATCH",
      message,
      details: {
        expectedSessionId: options.expectedSessionId,
        receivedSessionId: options.receivedSessionId,
      },
      errorName: "SessionMismatchToolCallError",
    });

    this.expectedSessionId = options.expectedSessionId;
    this.receivedSessionId = options.receivedSessionId;
  }
}

export class ToolNotFoundToolCallError extends StandardToolCallError {
  readonly code = "TOOL_NOT_FOUND" as const;

  constructor(options: ToolNotFoundToolCallErrorOptions) {
    super({
      callId: options.callId,
      toolName: options.toolName,
      code: "TOOL_NOT_FOUND",
      message: `tools/call TOOL_NOT_FOUND for callId "${options.callId}" and tool "${options.toolName}".`,
      details: {},
      errorName: "ToolNotFoundToolCallError",
    });
  }
}

export class TargetNotActionableToolCallError extends StandardToolCallError {
  readonly code = "TARGET_NOT_ACTIONABLE" as const;

  constructor(options: TargetNotActionableToolCallErrorOptions) {
    super({
      callId: options.callId,
      toolName: options.toolName,
      code: "TARGET_NOT_ACTIONABLE",
      message: `tools/call TARGET_NOT_ACTIONABLE for callId "${options.callId}" and tool "${options.toolName}".`,
      details: {},
      errorName: "TargetNotActionableToolCallError",
    });
  }
}

export class ActionExecutionFailedToolCallError extends StandardToolCallError {
  readonly code = "ACTION_EXECUTION_FAILED" as const;
  readonly reason: string;

  constructor(options: ActionExecutionFailedToolCallErrorOptions) {
    const summarizedReason = summarizeReason(options.reason);
    const message = `tools/call ACTION_EXECUTION_FAILED for callId "${options.callId}" and tool "${options.toolName}": ${summarizedReason}`;
    super({
      callId: options.callId,
      toolName: options.toolName,
      code: "ACTION_EXECUTION_FAILED",
      message,
      details: {
        reason: summarizedReason,
      },
      errorName: "ActionExecutionFailedToolCallError",
    });

    this.reason = summarizedReason;
  }
}

export class PolicyDeniedToolCallError extends StandardToolCallError {
  readonly code = "POLICY_DENIED" as const;
  readonly reason: string;

  constructor(options: PolicyDeniedToolCallErrorOptions) {
    const reason = options.reason?.trim() || "Policy denied this tools/call request.";
    const message = `tools/call POLICY_DENIED for callId "${options.callId}" and tool "${options.toolName}": ${reason}`;
    super({
      callId: options.callId,
      toolName: options.toolName,
      code: "POLICY_DENIED",
      message,
      details: {
        reason,
      },
      errorName: "PolicyDeniedToolCallError",
    });

    this.reason = reason;
  }
}

export function isStandardToolCallError(error: unknown): error is StandardToolCallError {
  return error instanceof StandardToolCallError;
}
