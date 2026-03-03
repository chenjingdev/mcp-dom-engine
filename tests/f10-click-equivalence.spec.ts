import { describe, expect, it } from "vitest";

import { createCoreEngine, createDomClickEquivalenceAction } from "../src/index";
import type { ToolsCallErrorCode, ToolsCallResponse } from "../src/core/types";

type ClickTarget = EventTarget & { click: () => void };

interface ClickHarness {
  target: ClickTarget;
  pathLog: string[];
  readCount: () => number;
}

function createClickHarness(incrementBy: number, mode: "sync" | "microtask" = "sync"): ClickHarness {
  let count = 0;
  const pathLog: string[] = [];
  const target = new EventTarget() as ClickTarget;

  target.addEventListener("click", () => {
    pathLog.push("dom.click-handler");
    if (mode === "microtask") {
      queueMicrotask(() => {
        count += incrementBy;
      });
      return;
    }

    count += incrementBy;
  });

  target.click = () => {
    pathLog.push("dom.target.click");
    target.dispatchEvent(new Event("click"));
  };

  return {
    target,
    pathLog,
    readCount: () => count,
  };
}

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
    reasonIncludes?: string;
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
  if (expected.reasonIncludes) {
    expect(String(response.error.details.reason)).toContain(expected.reasonIncludes);
  }
}

describe("F-10 click equivalence", () => {
  it("exports click-equivalence API from the package index entrypoint", async () => {
    const indexEntry = await import("../src/index");

    expect(typeof indexEntry.createDomClickEquivalenceAction).toBe("function");
  });

  it("proves manual click and tools/call traverse the same DOM click handler path", async () => {
    const harness = createClickHarness(1);
    const engine = createCoreEngine({ sessionId: "session-f10", screenId: "counter" });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter by clicking DOM button",
        action: createDomClickEquivalenceAction({
          resolveTarget: () => harness.target,
          readCount: harness.readCount,
          targetLabel: "counter-button",
        }),
      },
    ]);

    harness.target.click();
    expect(harness.readCount()).toBe(1);
    expect(harness.pathLog).toEqual(["dom.target.click", "dom.click-handler"]);

    const response = await engine.toolsCall({
      sessionId: "session-f10",
      callId: "call-f10-equivalence",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expect(response.isError).toBe(false);
    if (response.isError) {
      throw new Error("Expected success response.");
    }

    expect(response._meta.transport).toBe("direct");
    expectDurationMs(response._meta.durationMs);
    expect(response.result).toEqual({
      beforeCount: 1,
      afterCount: 2,
      increment: 1,
    });
    expect(harness.readCount()).toBe(2);

    const manualPath = harness.pathLog.slice(0, 2);
    const toolsCallPath = harness.pathLog.slice(2, 4);
    expect(toolsCallPath).toEqual(manualPath);
  });

  it("guarantees exact +1 counter increment for each tools/call invocation", async () => {
    const harness = createClickHarness(1);
    const engine = createCoreEngine({ sessionId: "session-f10", screenId: "counter" });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter by clicking DOM button",
        action: createDomClickEquivalenceAction({
          resolveTarget: () => harness.target,
          readCount: harness.readCount,
          targetLabel: "counter-button",
        }),
      },
    ]);

    const firstResponse = await engine.toolsCall({
      sessionId: "session-f10",
      callId: "call-f10-plus-one-1",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });
    expect(firstResponse.isError).toBe(false);
    if (!firstResponse.isError) {
      expect(firstResponse._meta.transport).toBe("direct");
      expectDurationMs(firstResponse._meta.durationMs);
      expect(firstResponse.result).toEqual({
        beforeCount: 0,
        afterCount: 1,
        increment: 1,
      });
    }

    const secondResponse = await engine.toolsCall({
      sessionId: "session-f10",
      callId: "call-f10-plus-one-2",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });
    expect(secondResponse.isError).toBe(false);
    if (!secondResponse.isError) {
      expect(secondResponse._meta.transport).toBe("direct");
      expectDurationMs(secondResponse._meta.durationMs);
      expect(secondResponse.result).toEqual({
        beforeCount: 1,
        afterCount: 2,
        increment: 1,
      });
    }

    expect(harness.readCount()).toBe(2);
  });

  it("supports microtask-delayed count updates when waitForCountUpdate is provided", async () => {
    const harness = createClickHarness(1, "microtask");
    const engine = createCoreEngine({ sessionId: "session-f10", screenId: "counter" });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter by clicking DOM button",
        action: createDomClickEquivalenceAction({
          resolveTarget: () => harness.target,
          readCount: harness.readCount,
          waitForCountUpdate: async () => {
            await Promise.resolve();
          },
          targetLabel: "counter-button",
        }),
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-f10",
      callId: "call-f10-async-plus-one",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expect(response.isError).toBe(false);
    if (!response.isError) {
      expect(response._meta.transport).toBe("direct");
      expectDurationMs(response._meta.durationMs);
      expect(response.result).toEqual({
        beforeCount: 0,
        afterCount: 1,
        increment: 1,
      });
    }
  });

  it("fails when microtask updates are not awaited", async () => {
    const harness = createClickHarness(1, "microtask");
    const engine = createCoreEngine({ sessionId: "session-f10", screenId: "counter" });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter by clicking DOM button",
        action: createDomClickEquivalenceAction({
          resolveTarget: () => harness.target,
          readCount: harness.readCount,
          targetLabel: "counter-button",
        }),
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-f10",
      callId: "call-f10-async-without-wait",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "ACTION_EXECUTION_FAILED",
      callId: "call-f10-async-without-wait",
      name: "counter.increment",
      reasonIncludes: "expected increment +1 but observed 0",
    });
  });

  it.each([0, -1])(
    "maps increment violation (observed %i) to ACTION_EXECUTION_FAILED",
    async (incrementBy) => {
      const harness = createClickHarness(incrementBy);
      const engine = createCoreEngine({ sessionId: "session-f10", screenId: "counter" });

      engine.replaceActiveTools([
        {
          name: "counter.increment",
          description: "Increment counter by clicking DOM button",
          action: createDomClickEquivalenceAction({
            resolveTarget: () => harness.target,
            readCount: harness.readCount,
            targetLabel: "counter-button",
          }),
        },
      ]);

      const response = await engine.toolsCall({
        sessionId: "session-f10",
        callId: `call-f10-increment-${incrementBy}`,
        name: "counter.increment",
        arguments: {},
        scopeVersion: currentScopeVersion(engine),
      });

      expectStandardErrorResponse(response, {
        code: "ACTION_EXECUTION_FAILED",
        callId: `call-f10-increment-${incrementBy}`,
        name: "counter.increment",
        reasonIncludes: `expected increment +1 but observed ${incrementBy}`,
      });
    },
  );

  it("maps missing target to ACTION_EXECUTION_FAILED", async () => {
    const engine = createCoreEngine({ sessionId: "session-f10", screenId: "counter" });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter by clicking DOM button",
        action: createDomClickEquivalenceAction({
          resolveTarget: () => null,
          readCount: () => 0,
          targetLabel: "counter-button",
        }),
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-f10",
      callId: "call-f10-missing-target",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "ACTION_EXECUTION_FAILED",
      callId: "call-f10-missing-target",
      name: "counter.increment",
      reasonIncludes: 'target "counter-button" is not actionable',
    });
  });

  it("maps non-finite counter reads to ACTION_EXECUTION_FAILED", async () => {
    const harness = createClickHarness(1);
    let readIndex = 0;
    const engine = createCoreEngine({ sessionId: "session-f10", screenId: "counter" });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter by clicking DOM button",
        action: createDomClickEquivalenceAction({
          resolveTarget: () => harness.target,
          readCount: () => {
            readIndex += 1;
            if (readIndex === 1) {
              return 0;
            }
            return Number.NaN;
          },
          targetLabel: "counter-button",
        }),
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-f10",
      callId: "call-f10-non-finite-count",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "ACTION_EXECUTION_FAILED",
      callId: "call-f10-non-finite-count",
      name: "counter.increment",
      reasonIncludes: "after count must be a finite number",
    });
  });

  it("maps target.click throws to ACTION_EXECUTION_FAILED", async () => {
    const engine = createCoreEngine({ sessionId: "session-f10", screenId: "counter" });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter by clicking DOM button",
        action: createDomClickEquivalenceAction({
          resolveTarget: () => ({
            click: () => {
              throw new Error("dom click failed");
            },
          }),
          readCount: () => 0,
          targetLabel: "counter-button",
        }),
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-f10",
      callId: "call-f10-click-throw",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "ACTION_EXECUTION_FAILED",
      callId: "call-f10-click-throw",
      name: "counter.increment",
      reasonIncludes: "dom click failed",
    });
  });

  it("maps click-equivalence violations to ACTION_EXECUTION_FAILED via tools/call", async () => {
    const harness = createClickHarness(2);
    const engine = createCoreEngine({ sessionId: "session-f10", screenId: "counter" });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter by clicking DOM button",
        action: createDomClickEquivalenceAction({
          resolveTarget: () => harness.target,
          readCount: harness.readCount,
          targetLabel: "counter-button",
        }),
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-f10",
      callId: "call-f10-violation",
      name: "counter.increment",
      arguments: {},
      scopeVersion: currentScopeVersion(engine),
    });

    expectStandardErrorResponse(response, {
      code: "ACTION_EXECUTION_FAILED",
      callId: "call-f10-violation",
      name: "counter.increment",
      reasonIncludes: "expected increment +1 but observed 2",
    });
    expect(harness.pathLog).toEqual(["dom.target.click", "dom.click-handler"]);
    expect(harness.readCount()).toBe(2);
  });
});
