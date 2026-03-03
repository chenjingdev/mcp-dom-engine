import { describe, expect, it, vi } from "vitest";

import { createCoreEngine, createDomClickEquivalenceAction } from "../src/index";
import type { CoreBridgeTransport, ToolsListResponse } from "../src/core/types";

type TransportMode = "direct" | "bridge";
type ClickTarget = EventTarget & { click: () => void };

interface ClickHarness {
  target: ClickTarget;
  pathLog: string[];
  readCount: () => number;
}

interface ModeFixture {
  engine: ReturnType<typeof createCoreEngine>;
  bridgeToolsList?: ReturnType<typeof vi.fn<CoreBridgeTransport["toolsList"]>>;
  bridgeToolsCall?: ReturnType<typeof vi.fn<CoreBridgeTransport["toolsCall"]>>;
}

function createClickHarness(incrementBy = 1): ClickHarness {
  let count = 0;
  const pathLog: string[] = [];
  const target = new EventTarget() as ClickTarget;

  target.addEventListener("click", () => {
    pathLog.push("dom.click-handler");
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

function expectDurationMs(durationMs: number): void {
  expect(Number.isInteger(durationMs)).toBe(true);
  expect(durationMs).toBeGreaterThanOrEqual(0);
}

function expectToolsListExact(
  response: ToolsListResponse,
  expectedTools: Array<{ name: string; description: string; inputSchema: null }>,
): void {
  expect(Number.isInteger(response.scopeVersion)).toBe(true);
  expect(response.scopeVersion).toBeGreaterThanOrEqual(0);
  expect(response.tools).toEqual(expectedTools);
}

function createModeFixture(mode: TransportMode, harness: ClickHarness): ModeFixture {
  const sessionId = `session-f14-${mode}`;
  const clickAction = createDomClickEquivalenceAction({
    resolveTarget: () => harness.target,
    readCount: harness.readCount,
    targetLabel: "counter-button",
  });

  if (mode === "direct") {
    const engine = createCoreEngine({
      sessionId,
      screenId: "home",
    });

    engine.replaceActiveTools([
      {
        name: "home.refresh",
        description: "Refresh home screen",
      },
    ]);
    engine.setActiveScreen("settings");
    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter by clicking DOM button",
        action: clickAction,
      },
    ]);
    engine.setActiveScreen("home");

    return { engine };
  }

  const bridgeToolsList = vi.fn<CoreBridgeTransport["toolsList"]>((context) => {
    const toolsByScreen = {
      home: [
        {
          name: "home.refresh",
          description: "Refresh home screen",
          inputSchema: null,
        },
      ],
      settings: [
        {
          name: "counter.increment",
          description: "Increment counter by clicking DOM button",
          inputSchema: null,
        },
      ],
    } as const;

    return {
      sessionId: context.sessionId,
      screenId: context.screenId,
      scopeVersion: context.scopeVersion,
      tools: toolsByScreen[context.screenId as keyof typeof toolsByScreen] ?? [],
    };
  });

  const bridgeToolsCall = vi.fn<CoreBridgeTransport["toolsCall"]>(async (context) => {
    if (context.screenId !== "settings" || context.request.name !== "counter.increment") {
      throw new Error(`Unexpected bridge tools/call target: ${context.screenId}/${context.request.name}`);
    }

    const result = await clickAction.execute({
      sessionId: context.sessionId,
      screenId: context.screenId,
      callId: context.request.callId,
      name: context.request.name,
      arguments: context.request.arguments,
      actionType: clickAction.type ?? "click",
    });

    return {
      sessionId: context.sessionId,
      screenId: context.screenId,
      callId: context.request.callId,
      name: context.request.name,
      isError: false,
      content: [],
      error: null,
      _meta: {
        errorCode: null,
        transport: "direct",
        durationMs: 0,
      },
      action: {
        type: clickAction.type ?? "click",
      },
      result,
    };
  });

  const engine = createCoreEngine({
    sessionId,
    screenId: "home",
    directTransportGuard: () => false,
    bridgeTransport: {
      toolsList: bridgeToolsList,
      toolsCall: bridgeToolsCall,
    },
  });

  return {
    engine,
    bridgeToolsList,
    bridgeToolsCall,
  };
}

describe("F-14 equivalence regression", () => {
  it.each<TransportMode>(["direct", "bridge"])(
    "keeps tools/list aligned with active screen state (%s)",
    (mode) => {
      const harness = createClickHarness();
      const fixture = createModeFixture(mode, harness);
      const sessionId = `session-f14-${mode}`;

      const homeList = fixture.engine.toolsList();
      expect(homeList.sessionId).toBe(sessionId);
      expect(homeList.screenId).toBe("home");
      expectToolsListExact(homeList, [
        {
          name: "home.refresh",
          description: "Refresh home screen",
          inputSchema: null,
        },
      ]);

      fixture.engine.setActiveScreen("settings");
      const settingsList = fixture.engine.toolsList();
      expect(settingsList.sessionId).toBe(sessionId);
      expect(settingsList.screenId).toBe("settings");
      expectToolsListExact(settingsList, [
        {
          name: "counter.increment",
          description: "Increment counter by clicking DOM button",
          inputSchema: null,
        },
      ]);

      fixture.engine.setActiveScreen("home");
      const homeAgain = fixture.engine.toolsList();
      expect(homeAgain.sessionId).toBe(sessionId);
      expect(homeAgain.screenId).toBe("home");
      expectToolsListExact(homeAgain, [
        {
          name: "home.refresh",
          description: "Refresh home screen",
          inputSchema: null,
        },
      ]);
      expect(homeAgain.scopeVersion).toBe(homeList.scopeVersion);

      if (fixture.bridgeToolsList) {
        expect(fixture.bridgeToolsList).toHaveBeenCalledTimes(3);
        expect(fixture.bridgeToolsList.mock.calls).toEqual([
          [
            {
              sessionId,
              screenId: "home",
              scopeVersion: homeList.scopeVersion,
            },
          ],
          [
            {
              sessionId,
              screenId: "settings",
              scopeVersion: settingsList.scopeVersion,
            },
          ],
          [
            {
              sessionId,
              screenId: "home",
              scopeVersion: homeAgain.scopeVersion,
            },
          ],
        ]);
      }
    },
  );

  it.each<TransportMode>(["direct", "bridge"])(
    "keeps tools/call equivalent to manual UI and guarantees +1 per invocation (%s)",
    async (mode) => {
      const harness = createClickHarness();
      const fixture = createModeFixture(mode, harness);

      fixture.engine.setActiveScreen("settings");
      const listOnSettings = fixture.engine.toolsList();
      expect(listOnSettings.screenId).toBe("settings");
      expectToolsListExact(listOnSettings, [
        {
          name: "counter.increment",
          description: "Increment counter by clicking DOM button",
          inputSchema: null,
        },
      ]);

      const toolName = listOnSettings.tools[0]?.name;
      if (!toolName) {
        throw new Error("Expected counter.increment tool on settings screen.");
      }

      const manualBefore = harness.readCount();
      harness.target.click();
      const manualAfter = harness.readCount();
      const manualIncrement = manualAfter - manualBefore;
      expect(manualIncrement).toBe(1);

      const manualPath = harness.pathLog.slice(0, 2);
      expect(manualPath).toEqual(["dom.target.click", "dom.click-handler"]);

      let expectedBefore = harness.readCount();
      for (let index = 0; index < 3; index += 1) {
        const response = await fixture.engine.toolsCall({
          sessionId: `session-f14-${mode}`,
          callId: `call-f14-${mode}-${index + 1}`,
          name: toolName,
          arguments: {},
          scopeVersion: listOnSettings.scopeVersion,
        });

        expect(response.isError).toBe(false);
        if (response.isError) {
          throw new Error("Expected successful tools/call response.");
        }

        const expectedCallId = `call-f14-${mode}-${index + 1}`;
        expect(response.sessionId).toBe(`session-f14-${mode}`);
        expect(response.screenId).toBe(listOnSettings.screenId);
        expect(response.callId).toBe(expectedCallId);
        expect(response.name).toBe(toolName);
        expect(response.action).toEqual({ type: "click" });
        expect(response._meta.transport).toBe(mode === "bridge" ? "bridge" : "direct");
        expect(response._meta.errorCode).toBeNull();
        expectDurationMs(response._meta.durationMs);
        expect(response.result).toEqual({
          beforeCount: expectedBefore,
          afterCount: expectedBefore + manualIncrement,
          increment: manualIncrement,
        });

        const callPathStart = 2 + index * 2;
        expect(harness.pathLog.slice(callPathStart, callPathStart + 2)).toEqual(manualPath);

        expectedBefore += manualIncrement;
      }

      expect(harness.readCount()).toBe(manualAfter + 3);
      expect(harness.pathLog).toHaveLength(8);

      if (fixture.bridgeToolsCall) {
        expect(fixture.bridgeToolsCall).toHaveBeenCalledTimes(3);
        for (const [index, [context]] of fixture.bridgeToolsCall.mock.calls.entries()) {
          expect(context.sessionId).toBe(`session-f14-${mode}`);
          expect(context.screenId).toBe("settings");
          expect(context.scopeVersion).toBe(listOnSettings.scopeVersion);
          expect(context.request.sessionId).toBe(`session-f14-${mode}`);
          expect(context.request.callId).toBe(`call-f14-${mode}-${index + 1}`);
          expect(context.request.name).toBe("counter.increment");
          expect(context.request.arguments).toEqual({});
          expect(context.request.scopeVersion).toBe(listOnSettings.scopeVersion);
        }
      }
    },
  );

  it.each<
    readonly [TransportMode, number]
  >([
    ["direct", 0],
    ["direct", 2],
    ["direct", -1],
    ["bridge", 0],
    ["bridge", 2],
    ["bridge", -1],
  ])("rejects non-+1 click increments (%s, observed %i)", async (mode, incrementBy) => {
    const harness = createClickHarness(incrementBy);
    const fixture = createModeFixture(mode, harness);

    fixture.engine.setActiveScreen("settings");
    const listOnSettings = fixture.engine.toolsList();
    const toolName = listOnSettings.tools[0]?.name;
    if (!toolName) {
      throw new Error("Expected counter.increment tool on settings screen.");
    }

    const response = await fixture.engine.toolsCall({
      sessionId: `session-f14-${mode}`,
      callId: `call-f14-${mode}-invalid-${incrementBy}`,
      name: toolName,
      arguments: {},
      scopeVersion: listOnSettings.scopeVersion,
    });

    expect(response.isError).toBe(true);
    if (!response.isError) {
      throw new Error("Expected tools/call to fail for non +1 increment.");
    }

    expect(response.error.code).toBe("ACTION_EXECUTION_FAILED");
    expect(response._meta.transport).toBe(mode === "bridge" ? "bridge" : "direct");
    expectDurationMs(response._meta.durationMs);
    expect(String(response.error.details.reason)).toContain(`observed ${incrementBy}`);
  });
});
