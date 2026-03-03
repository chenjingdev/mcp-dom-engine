import { describe, expect, it, vi } from "vitest";

import { createCoreEngine, createScopedToolRegistry } from "../src/index";

describe("F-06 tools/call dispatcher", () => {
  function currentScopeVersion(engine: ReturnType<typeof createCoreEngine>): number {
    return engine.toolsList().scopeVersion;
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
      action: { type: "submit" },
      result: {
        ok: true,
        receivedArguments: { step: 1 },
      },
    });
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
    expect(response.action).toEqual({ type: "click" });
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
    expect(response.result).toEqual({ value: 1 });
  });

  it("rejects session mismatch before action execution", async () => {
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

    await expect(
      engine.toolsCall({
        sessionId: "session-b",
        callId: "call-4",
        name: "counter.increment",
        arguments: {},
        scopeVersion: currentScopeVersion(engine),
      }),
    ).rejects.toThrow('tools/call sessionId mismatch: expected "session-a" but received "session-b".');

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

    expect(response.result).toBe("ok");
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("rejects stale scopeVersion after route transition with STALE_TOOL", async () => {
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

    await expect(
      engine.toolsCall({
        sessionId: "session-a",
        callId: "call-5-stale-route",
        name: "counter.increment",
        arguments: { step: 1 },
        scopeVersion: staleScopeVersion,
      }),
    ).rejects.toMatchObject({
      name: "StaleToolCallError",
      code: "STALE_TOOL",
      callId: "call-5-stale-route",
      toolName: "counter.increment",
      requestedScopeVersion: staleScopeVersion,
      currentScopeVersion: engine.toolsList().scopeVersion,
    });

    expect(homeExecute).not.toHaveBeenCalled();
    expect(settingsExecute).not.toHaveBeenCalled();
  });

  it("rejects stale scopeVersion after clear lifecycle with STALE_TOOL", async () => {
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

    await expect(
      engine.toolsCall({
        sessionId: "session-a",
        callId: "call-5-stale-clear",
        name: "counter.increment",
        arguments: { step: 1 },
        scopeVersion: staleScopeVersion,
      }),
    ).rejects.toMatchObject({
      name: "StaleToolCallError",
      code: "STALE_TOOL",
      callId: "call-5-stale-clear",
      toolName: "counter.increment",
      requestedScopeVersion: staleScopeVersion,
      currentScopeVersion: engine.toolsList().scopeVersion,
    });

    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects stale calls across shared registry engines on the same scope", async () => {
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

    await expect(
      engineA.toolsCall({
        sessionId: "session-a",
        callId: "call-shared-stale",
        name: "counter.increment",
        arguments: { step: 1 },
        scopeVersion: staleScopeVersion,
      }),
    ).rejects.toMatchObject({
      name: "StaleToolCallError",
      code: "STALE_TOOL",
      callId: "call-shared-stale",
      toolName: "counter.increment",
      requestedScopeVersion: staleScopeVersion,
      currentScopeVersion: engineA.toolsList().scopeVersion,
    });

    expect(executeA).not.toHaveBeenCalled();
    expect(executeB).not.toHaveBeenCalled();
  });

  it("rejects undefined arguments payloads", async () => {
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

    await expect(
      engine.toolsCall({
        sessionId: "session-a",
        callId: "call-6",
        name: "counter.increment",
        arguments: undefined as unknown,
        scopeVersion: currentScopeVersion(engine),
      }),
    ).rejects.toThrow("tools/call arguments field must not be undefined.");

    expect(execute).not.toHaveBeenCalled();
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

    await expect(
      engine.toolsCall({
        sessionId: "session-a",
        callId: "call-7",
        name: "counter.set",
        arguments: {},
        scopeVersion: currentScopeVersion(engine),
      }),
    ).rejects.toMatchObject({
      name: "InvalidToolCallArgumentError",
      code: "INVALID_ARGUMENT",
      callId: "call-7",
      toolName: "counter.set",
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

    await expect(
      engine.toolsCall({
        sessionId: "session-a",
        callId: "call-8",
        name: "counter.set",
        arguments: {
          value: "invalid-number",
        },
        scopeVersion: currentScopeVersion(engine),
      }),
    ).rejects.toMatchObject({
      name: "InvalidToolCallArgumentError",
      code: "INVALID_ARGUMENT",
      callId: "call-8",
      toolName: "counter.set",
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

    await expect(
      engine.toolsCall({
        sessionId: "session-a",
        callId: "call-9",
        name: "counter.never",
        arguments: { any: "value" },
        scopeVersion: currentScopeVersion(engine),
      }),
    ).rejects.toMatchObject({
      name: "InvalidToolCallArgumentError",
      code: "INVALID_ARGUMENT",
      callId: "call-9",
      toolName: "counter.never",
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

    await expect(
      engine.toolsCall({
        sessionId: "session-a",
        callId: "call-10",
        name: "counter.set",
        arguments: {
          value: "invalid-number",
        },
        scopeVersion: currentScopeVersion(engine),
      }),
    ).rejects.toMatchObject({
      name: "InvalidToolCallArgumentError",
      code: "INVALID_ARGUMENT",
      callId: "call-10",
      toolName: "counter.set",
    });

    expect(execute).not.toHaveBeenCalled();
  });
});
