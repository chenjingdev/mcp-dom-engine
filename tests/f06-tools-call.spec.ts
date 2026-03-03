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
});
