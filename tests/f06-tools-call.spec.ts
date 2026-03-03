import { describe, expect, it, vi } from "vitest";

import { createCoreEngine, createScopedToolRegistry } from "../src/index";
import type { ScopedToolRegistry, ToolsCallErrorCode, ToolsCallRequest, ToolsCallResponse } from "../src/core/types";

describe("F-06 tools/call dispatcher", () => {
  function currentScopeVersion(engine: ReturnType<typeof createCoreEngine>): number {
    return engine.toolsList().scopeVersion;
  }

  function expectDurationMs(durationMs: number): void {
    expect(Number.isInteger(durationMs)).toBe(true);
    expect(durationMs).toBeGreaterThanOrEqual(0);
  }

  function expectStandardErrorResponse(
    response: ToolsCallResponse,
    expected: {
      code: ToolsCallErrorCode;
      callId: string;
      name: string;
      details?: Record<string, unknown>;
      messageIncludes?: string;
    },
  ): void {
    expect(response.isError).toBe(true);
    if (!response.isError) {
      throw new Error("Expected tools/call to return an error response.");
    }

    expect(response.callId).toBe(expected.callId);
    expect(response.name).toBe(expected.name);
    expect(response.error.code).toBe(expected.code);
    expect(response._meta.errorCode).toBe(expected.code);
    expect(response._meta.transport).toBe("direct");
    expectDurationMs(response._meta.durationMs);
    expect(response.content).toHaveLength(1);
    expect(response.content[0]).toEqual({
      type: "text",
      text: response.error.message,
    });
    expect(response.content[0]?.text).toContain(expected.code);
    if (expected.messageIncludes) {
      expect(response.error.message).toContain(expected.messageIncludes);
    }
    expect(response.error.details).toEqual(expected.details ?? {});
  }

  it("executes the declared action for a tool call", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn((context: { arguments: unknown }) => ({
      ok: true,
      receivedArguments: context.arguments,
    }));

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          type: "submit",
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-1",
      name: "counter.increment",
      arguments: { step: 1 },
      scopeVersion: currentScopeVersion(engine),
    });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith({
      sessionId: "session-a",
      screenId: "home",
      callId: "call-1",
      name: "counter.increment",
      arguments: { step: 1 },
      actionType: "submit",
    });
    expect(response).toEqual({
      sessionId: "session-a",
      screenId: "home",
      callId: "call-1",
      name: "counter.increment",
      isError: false,
      content: [],
      error: null,
      _meta: {
        errorCode: null,
        transport: "direct",
        durationMs: expect.any(Number),
      },
      action: { type: "submit" },
      result: {
        ok: true,
        receivedArguments: { step: 1 },
      },
    });
    expectDurationMs(response._meta.durationMs);
  });

  it("defaults action type to click when the declared action type is omitted", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "clicked");

    engine.replaceActiveTools([
      {
        name: "counter.click",
        description: "Click counter button",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-2",
      name: "counter.click",
      arguments: null,
      scopeVersion: currentScopeVersion(engine),
    });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith({
      sessionId: "session-a",
      screenId: "home",
      callId: "call-2",
      name: "counter.click",
      arguments: null,
      actionType: "click",
    });

    expect(response.isError).toBe(false);
    if (response.isError) {
      throw new Error("Expected success response.");
    }

    expect(response.action).toEqual({ type: "click" });
    expect(response._meta.errorCode).toBeNull();
    expect(response._meta.transport).toBe("direct");
    expectDurationMs(response._meta.durationMs);
  });

  it("clamps durationMs to zero when the system clock moves backwards", async () => {
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValueOnce(100).mockReturnValueOnce(90);

    try {
      const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
      engine.replaceActiveTools([
        {
          name: "counter.increment",
          description: "Increment counter",
          action: {
            execute: () => "ok",
          },
        },
      ]);

      const response = await engine.toolsCall({
        sessionId: "session-a",
        callId: "call-negative-duration",
        name: "counter.increment",
        arguments: {},
        scopeVersion: currentScopeVersion(engine),
      });

      expect(response._meta.durationMs).toBe(0);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("forwards request arguments and identifiers to the action execution context", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn((context: { arguments: unknown }) => context.arguments);
    const argumentsPayload = {
      value: 10,
      options: {
        clamp: true,
      },
    };

    engine.replaceActiveTools([
      {
        name: "counter.set",
        description: "Set counter value",
        action: {
          type: "set",
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-3",
      name: "counter.set",
      arguments: argumentsPayload,
      scopeVersion: currentScopeVersion(engine),
    });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith({
      sessionId: "session-a",
      screenId: "home",
      callId: "call-3",
      name: "counter.set",
      arguments: argumentsPayload,
      actionType: "set",
    });

    expect(response.isError).toBe(false);
    if (response.isError) {
      throw new Error("Expected success response.");
    }

    expect(response._meta.transport).toBe("direct");
    expectDurationMs(response._meta.durationMs);
    expect(response.result).toEqual(argumentsPayload);
  });

  it("executes action when arguments satisfy the declared input schema", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn((context: { arguments: unknown }) => context.arguments);

    engine.replaceActiveTools([
      {
        name: "counter.set",
        description: "Set counter value",
        inputSchema: {
          type: "object",
          required: ["value"],
          properties: {
            value: { type: "number" },
          },
        },
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-3-schema-pass",
      name: "counter.set",
      arguments: {
        value: 1,
      },
      scopeVersion: currentScopeVersion(engine),
    });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(response.isError).toBe(false);
    if (response.isError) {
      throw new Error("Expected success response.");
    }

    expect(response._meta.transport).toBe("direct");
    expectDurationMs(response._meta.durationMs);
    expect(response.result).toEqual({ value: 1 });
  });

  it("returns SESSION_MISMATCH before action execution", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-b",
      callId: "call-4",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "SESSION_MISMATCH",
      callId: "call-4",
      name: "counter.increment",
      details: {
        expectedSessionId: "session-a",
        receivedSessionId: "session-b",
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("captures call scope at dispatch start even if active screen changes during async execution", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(async (context: { screenId: string }) => {
      engine.setActiveScreen("settings");
      await Promise.resolve();
      return { executedOnScreen: context.screenId };
    });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-5",
      name: "counter.increment",
      arguments: { step: 1 },
      scopeVersion: currentScopeVersion(engine),
    });

    expect(response.isError).toBe(false);
    if (response.isError) {
      throw new Error("Expected success response.");
    }

    expect(response._meta.transport).toBe("direct");
    expectDurationMs(response._meta.durationMs);
    expect(response.screenId).toBe("home");
    expect(response.result).toEqual({ executedOnScreen: "home" });
    expect(engine.screenId).toBe("settings");
  });

  it("executes action when request scopeVersion matches current tools/list state", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute,
        },
      },
    ]);

    const { scopeVersion } = engine.toolsList();
    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-5-scope-current",
      name: "counter.increment",
      arguments: { step: 1 },
      scopeVersion,
    });

    expect(response.isError).toBe(false);
    if (response.isError) {
      throw new Error("Expected success response.");
    }

    expect(response._meta.transport).toBe("direct");
    expectDurationMs(response._meta.durationMs);
    expect(response.result).toBe("ok");
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("returns STALE_TOOL after route transition", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const homeExecute = vi.fn(() => "home");
    const settingsExecute = vi.fn(() => "settings");

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter on home",
        action: {
          execute: homeExecute,
        },
      },
    ]);

    const staleScopeVersion = engine.toolsList().scopeVersion;
    engine.setActiveScreen("settings");
    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter on settings",
        action: {
          execute: settingsExecute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-5-stale-route",
      name: "counter.increment",
      arguments: { step: 1 },
      scopeVersion: staleScopeVersion,
    });

    expectStandardErrorResponse(response, {
      code: "STALE_TOOL",
      callId: "call-5-stale-route",
      name: "counter.increment",
      details: {
        requestedScopeVersion: staleScopeVersion,
        currentScopeVersion: engine.toolsList().scopeVersion,
      },
    });
    expect(homeExecute).not.toHaveBeenCalled();
    expect(settingsExecute).not.toHaveBeenCalled();
  });

  it("returns STALE_TOOL after clear lifecycle", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute,
        },
      },
    ]);
    const staleScopeVersion = engine.toolsList().scopeVersion;
    engine.clearActiveTools();

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-5-stale-clear",
      name: "counter.increment",
      arguments: { step: 1 },
      scopeVersion: staleScopeVersion,
    });

    expectStandardErrorResponse(response, {
      code: "STALE_TOOL",
      callId: "call-5-stale-clear",
      name: "counter.increment",
      details: {
        requestedScopeVersion: staleScopeVersion,
        currentScopeVersion: engine.toolsList().scopeVersion,
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns STALE_TOOL for stale calls across shared registry engines on the same scope", async () => {
    const registry = createScopedToolRegistry();
    const engineA = createCoreEngine({ sessionId: "session-a", screenId: "home", registry });
    const engineB = createCoreEngine({ sessionId: "session-a", screenId: "home", registry });
    const executeA = vi.fn(() => "A");
    const executeB = vi.fn(() => "B");

    engineA.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment on A",
        action: {
          execute: executeA,
        },
      },
    ]);

    const staleScopeVersion = engineA.toolsList().scopeVersion;
    engineB.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment on B",
        action: {
          execute: executeB,
        },
      },
    ]);

    const response = await engineA.toolsCall({
      sessionId: "session-a",
      callId: "call-shared-stale",
      name: "counter.increment",
      arguments: { step: 1 },
      scopeVersion: staleScopeVersion,
    });

    expectStandardErrorResponse(response, {
      code: "STALE_TOOL",
      callId: "call-shared-stale",
      name: "counter.increment",
      details: {
        requestedScopeVersion: staleScopeVersion,
        currentScopeVersion: engineA.toolsList().scopeVersion,
      },
    });
    expect(executeA).not.toHaveBeenCalled();
    expect(executeB).not.toHaveBeenCalled();
  });

  it("returns TOOL_NOT_FOUND for unknown tools", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-not-found",
      name: "counter.missing",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "TOOL_NOT_FOUND",
      callId: "call-not-found",
      name: "counter.missing",
    });
  });

  it("returns TARGET_NOT_ACTIONABLE when action is missing", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });

    engine.replaceActiveTools([
      {
        name: "counter.preview",
        description: "Preview counter",
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-target-not-actionable",
      name: "counter.preview",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "TARGET_NOT_ACTIONABLE",
      callId: "call-target-not-actionable",
      name: "counter.preview",
    });
  });

  it("returns ACTION_EXECUTION_FAILED when action throws", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => {
      throw new Error("execution exploded");
    });

    engine.replaceActiveTools([
      {
        name: "counter.explode",
        description: "Throw an error",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-action-failed",
      name: "counter.explode",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "ACTION_EXECUTION_FAILED",
      callId: "call-action-failed",
      name: "counter.explode",
      details: {
        reason: "execution exploded",
      },
    });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("returns ACTION_EXECUTION_FAILED with fallback reason for blank error messages", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => {
      throw new Error("   ");
    });

    engine.replaceActiveTools([
      {
        name: "counter.explode",
        description: "Throw an empty error",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-action-empty-error",
      name: "counter.explode",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "ACTION_EXECUTION_FAILED",
      callId: "call-action-empty-error",
      name: "counter.explode",
      details: {
        reason: "Unknown execution failure.",
      },
    });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("returns POLICY_DENIED when policy hook denies execution", async () => {
    const engine = createCoreEngine({
      sessionId: "session-a",
      screenId: "home",
      toolsCallPolicy: () => ({
        allowed: false,
        reason: "blocked by test policy",
      }),
    });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-policy-denied",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "POLICY_DENIED",
      callId: "call-policy-denied",
      name: "counter.increment",
      details: {
        reason: "blocked by test policy",
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns POLICY_DENIED when policy hook throws", async () => {
    const engine = createCoreEngine({
      sessionId: "session-a",
      screenId: "home",
      toolsCallPolicy: () => {
        throw new Error("policy exploded");
      },
    });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-policy-throws",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "POLICY_DENIED",
      callId: "call-policy-throws",
      name: "counter.increment",
      details: {
        reason: "Policy evaluation failed: policy exploded",
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns POLICY_DENIED when policy hook returns an invalid decision payload", async () => {
    const engine = createCoreEngine({
      sessionId: "session-a",
      screenId: "home",
      toolsCallPolicy: () =>
        ({
          allowed: "no",
        }) as unknown as { allowed: boolean },
    });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-policy-invalid-decision",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "POLICY_DENIED",
      callId: "call-policy-invalid-decision",
      name: "counter.increment",
      messageIncludes: "Policy evaluation failed",
      details: {
        reason: "Policy evaluation failed: tools/call policy decision.allowed must be a boolean.",
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns INVALID_ARGUMENT when arguments payload is undefined", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-6",
      name: "counter.increment",
      arguments: undefined as unknown,
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "INVALID_ARGUMENT",
      callId: "call-6",
      name: "counter.increment",
      messageIncludes: "tools/call arguments field must not be undefined.",
      details: {
        issues: [
          {
            path: "$.request",
            message: "tools/call arguments field must not be undefined.",
          },
        ],
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns INVALID_ARGUMENT when scopeVersion field is missing", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-missing-scope-version",
      name: "counter.increment",
      arguments: {},
    } as unknown as ToolsCallRequest);

    expectStandardErrorResponse(response, {
      code: "INVALID_ARGUMENT",
      callId: "call-missing-scope-version",
      name: "counter.increment",
      messageIncludes: "tools/call scopeVersion field is required.",
      details: {
        issues: [
          {
            path: "$.request",
            message: "tools/call scopeVersion field is required.",
          },
        ],
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns INVALID_ARGUMENT when sessionId has an invalid type", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: 123,
      callId: "call-invalid-session-id",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    } as unknown as ToolsCallRequest);

    expectStandardErrorResponse(response, {
      code: "INVALID_ARGUMENT",
      callId: "call-invalid-session-id",
      name: "counter.increment",
      messageIncludes: "tools/call sessionId must be a string.",
      details: {
        issues: [
          {
            path: "$.request",
            message: "tools/call sessionId must be a string.",
          },
        ],
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns INVALID_ARGUMENT with fallback identifiers for non-object requests", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });

    const response = await engine.toolsCall(null as unknown as ToolsCallRequest);

    expectStandardErrorResponse(response, {
      code: "INVALID_ARGUMENT",
      callId: "invalid-call-id",
      name: "invalid-tool-name",
      messageIncludes: "tools/call request must be a plain object.",
      details: {
        issues: [
          {
            path: "$.request",
            message: "tools/call request must be a plain object.",
          },
        ],
      },
    });
  });

  it("returns ACTION_EXECUTION_FAILED with trace metadata when direct path throws a non-standard error", async () => {
    const throwingRegistry: ScopedToolRegistry = {
      registerTools: () => 0,
      replaceTools: () => 0,
      clearScreen: () => 0,
      listTools: () => [],
      getScopeVersion: () => 0,
      getTool: () => {
        throw new Error("registry exploded");
      },
    };

    const engine = createCoreEngine({
      sessionId: "session-a",
      screenId: "home",
      registry: throwingRegistry,
    });

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-direct-registry-throw",
      name: "counter.increment",
      arguments: {},
      scopeVersion: 0,
    });

    expectStandardErrorResponse(response, {
      code: "ACTION_EXECUTION_FAILED",
      callId: "call-direct-registry-throw",
      name: "counter.increment",
      messageIncludes: "Direct transport execution failed: registry exploded",
      details: {
        reason: "Direct transport execution failed: registry exploded",
      },
    });
  });

  it("returns INVALID_ARGUMENT and does not execute when required field is missing", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.set",
        description: "Set counter value",
        inputSchema: {
          type: "object",
          required: ["value"],
          properties: {
            value: { type: "number" },
          },
        },
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-7",
      name: "counter.set",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "INVALID_ARGUMENT",
      callId: "call-7",
      name: "counter.set",
      details: {
        issues: [
          {
            path: "$.value",
            message: 'Required property "value" is missing.',
          },
        ],
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns INVALID_ARGUMENT and does not execute on argument type mismatch", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.set",
        description: "Set counter value",
        inputSchema: {
          type: "object",
          required: ["value"],
          properties: {
            value: { type: "number" },
          },
        },
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-8",
      name: "counter.set",
      arguments: {
        value: "invalid-number",
      },
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "INVALID_ARGUMENT",
      callId: "call-8",
      name: "counter.set",
      details: {
        issues: [
          {
            path: "$.value",
            message: "Expected type number but received string.",
          },
        ],
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns INVALID_ARGUMENT and does not execute when inputSchema is false", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.never",
        description: "Never allow call",
        inputSchema: false,
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-9",
      name: "counter.never",
      arguments: { any: "value" },
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "INVALID_ARGUMENT",
      callId: "call-9",
      name: "counter.never",
      details: {
        issues: [
          {
            path: "$",
            message: "Value is disallowed by schema.",
          },
        ],
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns INVALID_ARGUMENT and does not execute when nested schema definition is invalid", async () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const execute = vi.fn(() => "ok");

    engine.replaceActiveTools([
      {
        name: "counter.set",
        description: "Set counter value",
        inputSchema: {
          type: "object",
          properties: {
            value: "number" as unknown as Record<string, unknown>,
          },
        },
        action: {
          execute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-a",
      callId: "call-10",
      name: "counter.set",
      arguments: {
        value: "invalid-number",
      },
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "INVALID_ARGUMENT",
      callId: "call-10",
      name: "counter.set",
      details: {
        issues: [
          {
            path: "$.value",
            message: "Schema property definition is invalid.",
          },
        ],
      },
    });
    expect(execute).not.toHaveBeenCalled();
  });
});
