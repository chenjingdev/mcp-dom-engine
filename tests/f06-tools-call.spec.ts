import { describe, expect, it, vi } from "vitest";

import { createCoreEngine } from "../src/index";

describe("F-06 tools/call dispatcher", () => {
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
    });

    expect(response.screenId).toBe("home");
    expect(response.result).toEqual({ executedOnScreen: "home" });
    expect(engine.screenId).toBe("settings");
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
