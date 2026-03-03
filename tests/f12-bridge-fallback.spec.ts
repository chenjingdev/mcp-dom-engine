import { describe, expect, it, vi } from "vitest";

import { createCoreEngine } from "../src/index";
import type { CoreBridgeTransport, ToolsCallRequest, ToolsCallResponse, ToolsListResponse } from "../src/core/types";

function expectDurationMs(durationMs: number): void {
  expect(Number.isInteger(durationMs)).toBe(true);
  expect(durationMs).toBeGreaterThanOrEqual(0);
}

describe("F-12 bridge fallback", () => {
  it("keeps direct path when direct criteria are satisfied", async () => {
    const directExecute = vi.fn(() => ({ source: "direct" }));
    const bridgeToolsList = vi.fn((_: Parameters<CoreBridgeTransport["toolsList"]>[0]): ToolsListResponse => ({
      sessionId: "session-f12",
      screenId: "home",
      scopeVersion: 99,
      tools: [],
    }));
    const bridgeToolsCall = vi.fn(async (_: Parameters<CoreBridgeTransport["toolsCall"]>[0]): Promise<ToolsCallResponse> => ({
      sessionId: "session-f12",
      screenId: "home",
      callId: "call-f12-direct",
      name: "counter.increment",
      isError: false,
      content: [],
      error: null,
      _meta: {
        errorCode: null,
        transport: "bridge",
        durationMs: 0,
      },
      action: { type: "submit" },
      result: { source: "bridge" },
    }));
    const directTransportGuard = vi.fn(() => true);

    const engine = createCoreEngine({
      sessionId: "session-f12",
      screenId: "home",
      directTransportGuard,
      bridgeTransport: {
        toolsList: bridgeToolsList,
        toolsCall: bridgeToolsCall,
      },
    });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          type: "submit",
          execute: directExecute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-f12",
      callId: "call-f12-direct",
      name: "counter.increment",
      arguments: { step: 1 },
      scopeVersion: engine.toolsList().scopeVersion,
    });

    expect(directTransportGuard).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "tools/call",
      }),
    );
    expect(bridgeToolsCall).not.toHaveBeenCalled();
    expect(directExecute).toHaveBeenCalledTimes(1);
    expect(response.isError).toBe(false);
    if (!response.isError) {
      expect(response._meta.transport).toBe("direct");
      expectDurationMs(response._meta.durationMs);
      expect(response.result).toEqual({ source: "direct" });
    }
  });

  it("falls back tools/call to bridge and sets _meta.transport=bridge when direct criteria are not met", async () => {
    const directExecute = vi.fn(() => ({ source: "direct" }));
    const bridgeToolsCall = vi.fn(async (_: Parameters<CoreBridgeTransport["toolsCall"]>[0]): Promise<ToolsCallResponse> => ({
      sessionId: "session-f12",
      screenId: "home",
      callId: "call-f12-fallback",
      name: "counter.increment",
      isError: false,
      content: [],
      error: null,
      _meta: {
        errorCode: null,
        transport: "direct",
        durationMs: 0,
      },
      action: { type: "submit" },
      result: { source: "bridge" },
    }));

    const engine = createCoreEngine({
      sessionId: "session-f12",
      screenId: "home",
      directTransportGuard: () => false,
      bridgeTransport: {
        toolsList: () => ({
          sessionId: "session-f12",
          screenId: "home",
          scopeVersion: 7,
          tools: [],
        }),
        toolsCall: bridgeToolsCall,
      },
    });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          type: "submit",
          execute: directExecute,
        },
      },
    ]);

    const response = await engine.toolsCall({
      sessionId: "session-f12",
      callId: "call-f12-fallback",
      name: "counter.increment",
      arguments: { step: 1 },
      scopeVersion: 7,
    });

    expect(bridgeToolsCall).toHaveBeenCalledTimes(1);
    expect(directExecute).not.toHaveBeenCalled();
    expect(response.isError).toBe(false);
    if (!response.isError) {
      expect(response.result).toEqual({ source: "bridge" });
      expect(response._meta).toEqual(expect.objectContaining({
        errorCode: null,
        transport: "bridge",
      }));
      expectDurationMs(response._meta.durationMs);
    }
  });

  it("falls back tools/list to bridge when direct criteria are not met", () => {
    const bridgeToolsList = vi.fn((_: Parameters<CoreBridgeTransport["toolsList"]>[0]): ToolsListResponse => ({
      sessionId: "session-f12",
      screenId: "bridge-screen",
      scopeVersion: 42,
      tools: [
        {
          name: "bridge.tool",
          description: "Bridge tool",
          inputSchema: null,
        },
      ],
    }));

    const engine = createCoreEngine({
      sessionId: "session-f12",
      screenId: "home",
      directTransportGuard: () => false,
      bridgeTransport: {
        toolsList: bridgeToolsList,
        toolsCall: async () => ({
          sessionId: "session-f12",
          screenId: "bridge-screen",
          callId: "call-unused",
          name: "unused",
          isError: false,
          content: [],
          error: null,
          _meta: {
            errorCode: null,
            transport: "bridge",
            durationMs: 0,
          },
          action: { type: "click" },
          result: null,
        }),
      },
    });

    engine.replaceActiveTools([
      {
        name: "direct.only",
        description: "Direct only tool",
      },
    ]);

    const listResponse = engine.toolsList();

    expect(bridgeToolsList).toHaveBeenCalledTimes(1);
    expect(bridgeToolsList).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: "session-f12",
        screenId: "home",
      }),
    );
    expect(listResponse).toEqual({
      sessionId: "session-f12",
      screenId: "bridge-screen",
      scopeVersion: 42,
      tools: [
        {
          name: "bridge.tool",
          description: "Bridge tool",
          inputSchema: null,
        },
      ],
    });
  });

  it("keeps bridge responses compatible with tools/list and tools/call interfaces", async () => {
    const bridgeToolsListResponse: ToolsListResponse = {
      sessionId: "session-f12",
      screenId: "bridge-screen",
      scopeVersion: 11,
      tools: [
        {
          name: "bridge.echo",
          description: "Echo bridge arguments",
          inputSchema: {
            type: "object",
            required: ["message"],
            properties: {
              message: { type: "string" },
            },
          },
        },
      ],
    };

    const bridgeToolsCallResponse: ToolsCallResponse = {
      sessionId: "session-f12",
      screenId: "bridge-screen",
      callId: "call-f12-compat",
      name: "bridge.echo",
      isError: true,
      content: [
        {
          type: "text",
          text: "tools/call TOOL_NOT_FOUND for callId \"call-f12-compat\" and tool \"bridge.echo\".",
        },
      ],
      error: {
        code: "TOOL_NOT_FOUND",
        message: "tools/call TOOL_NOT_FOUND for callId \"call-f12-compat\" and tool \"bridge.echo\".",
        details: {},
      },
      _meta: {
        errorCode: "TOOL_NOT_FOUND",
        transport: "direct",
        durationMs: 0,
      },
    };

    const engine = createCoreEngine({
      sessionId: "session-f12",
      screenId: "home",
      directTransportGuard: () => false,
      bridgeTransport: {
        toolsList: () => bridgeToolsListResponse,
        toolsCall: async () => bridgeToolsCallResponse,
      },
    });

    const listResponse = engine.toolsList();
    expect(listResponse).toEqual(bridgeToolsListResponse);

    const callResponse = await engine.toolsCall({
      sessionId: "session-f12",
      callId: "call-f12-compat",
      name: "bridge.echo",
      arguments: {
        message: "hello",
      },
      scopeVersion: listResponse.scopeVersion,
    });

    expect(callResponse).toMatchObject({
      sessionId: "session-f12",
      screenId: "bridge-screen",
      callId: "call-f12-compat",
      name: "bridge.echo",
      isError: true,
      content: [
        {
          type: "text",
        },
      ],
      error: {
        code: "TOOL_NOT_FOUND",
      },
      _meta: {
        errorCode: "TOOL_NOT_FOUND",
        transport: "bridge",
        durationMs: expect.any(Number),
      },
    });
    if (callResponse.isError) {
      expectDurationMs(callResponse._meta.durationMs);
    }
  });

  it("falls back to bridge when direct guard throws", async () => {
    const directExecute = vi.fn(() => ({ source: "direct" }));
    const bridgeToolsList = vi.fn((): ToolsListResponse => ({
      sessionId: "session-f12",
      screenId: "bridge-screen",
      scopeVersion: 17,
      tools: [],
    }));
    const bridgeToolsCall = vi.fn(async (): Promise<ToolsCallResponse> => ({
      sessionId: "session-f12",
      screenId: "bridge-screen",
      callId: "call-f12-guard-throw",
      name: "counter.increment",
      isError: false,
      content: [],
      error: null,
      _meta: {
        errorCode: null,
        transport: "direct",
        durationMs: 0,
      },
      action: { type: "submit" },
      result: { source: "bridge" },
    }));

    const engine = createCoreEngine({
      sessionId: "session-f12",
      screenId: "home",
      directTransportGuard: () => {
        throw new Error("guard failed");
      },
      bridgeTransport: {
        toolsList: bridgeToolsList,
        toolsCall: bridgeToolsCall,
      },
    });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
        action: {
          execute: directExecute,
        },
      },
    ]);

    const listResponse = engine.toolsList();
    expect(listResponse.screenId).toBe("bridge-screen");
    expect(bridgeToolsList).toHaveBeenCalledTimes(1);

    const callResponse = await engine.toolsCall({
      sessionId: "session-f12",
      callId: "call-f12-guard-throw",
      name: "counter.increment",
      arguments: { step: 1 },
      scopeVersion: listResponse.scopeVersion,
    });

    expect(bridgeToolsCall).toHaveBeenCalledTimes(1);
    expect(directExecute).not.toHaveBeenCalled();
    expect(callResponse.isError).toBe(false);
    if (!callResponse.isError) {
      expect(callResponse._meta.transport).toBe("bridge");
      expectDurationMs(callResponse._meta.durationMs);
      expect(callResponse.result).toEqual({ source: "bridge" });
    }
  });

  it("returns ACTION_EXECUTION_FAILED when bridge returns malformed error payload", async () => {
    const engine = createCoreEngine({
      sessionId: "session-f12",
      screenId: "home",
      directTransportGuard: () => false,
      bridgeTransport: {
        toolsList: () => ({
          sessionId: "session-f12",
          screenId: "bridge-screen",
          scopeVersion: 23,
          tools: [],
        }),
        toolsCall: async () =>
          ({
            sessionId: "session-f12",
            screenId: "bridge-screen",
            callId: "call-f12-malformed-bridge",
            name: "counter.increment",
            isError: true,
            content: [{ type: "text", text: "broken bridge error payload" }],
            error: null,
            _meta: {
              errorCode: null,
              transport: "bridge",
              durationMs: 0,
            },
          }) as unknown as ToolsCallResponse,
      },
    });

    const response = await engine.toolsCall({
      sessionId: "session-f12",
      callId: "call-f12-malformed-bridge",
      name: "counter.increment",
      arguments: {},
      scopeVersion: 23,
    });

    expect(response.isError).toBe(true);
    if (!response.isError) {
      throw new Error("Expected error response.");
    }

    expect(response.error.code).toBe("ACTION_EXECUTION_FAILED");
    expect(response._meta).toEqual({
      errorCode: "ACTION_EXECUTION_FAILED",
      transport: "bridge",
      durationMs: expect.any(Number),
    });
    expectDurationMs(response._meta.durationMs);
    expect(String(response.error.details.reason)).toContain("Bridge tools/call error response must include an error object.");
  });

  it("returns ACTION_EXECUTION_FAILED with bridge metadata when bridge toolsCall throws", async () => {
    const engine = createCoreEngine({
      sessionId: "session-f12",
      screenId: "home",
      directTransportGuard: () => false,
      bridgeTransport: {
        toolsList: () => ({
          sessionId: "session-f12",
          screenId: "bridge-screen",
          scopeVersion: 31,
          tools: [],
        }),
        toolsCall: async () => {
          throw new Error("bridge timeout");
        },
      },
    });

    const response = await engine.toolsCall({
      sessionId: "session-f12",
      callId: "call-f12-bridge-throw",
      name: "counter.increment",
      arguments: {},
      scopeVersion: 31,
    });

    expect(response.isError).toBe(true);
    if (!response.isError) {
      throw new Error("Expected error response.");
    }

    expect(response.error.code).toBe("ACTION_EXECUTION_FAILED");
    expect(response._meta).toEqual({
      errorCode: "ACTION_EXECUTION_FAILED",
      transport: "bridge",
      durationMs: expect.any(Number),
    });
    expectDurationMs(response._meta.durationMs);
    expect(String(response.error.details.reason)).toContain("Bridge transport execution failed: bridge timeout");
  });

  it("keeps INVALID_ARGUMENT + durationMs on malformed bridge-routed requests", async () => {
    const engine = createCoreEngine({
      sessionId: "session-f12",
      screenId: "home",
      directTransportGuard: () => false,
      bridgeTransport: {
        toolsList: () => ({
          sessionId: "session-f12",
          screenId: "bridge-screen",
          scopeVersion: 37,
          tools: [],
        }),
        toolsCall: async () => {
          throw new Error("bridge should not be called for malformed request");
        },
      },
    });

    const response = await engine.toolsCall({
      sessionId: "session-f12",
      callId: "call-f12-bridge-malformed-request",
      name: "counter.increment",
      arguments: {},
    } as unknown as ToolsCallRequest);

    expect(response.isError).toBe(true);
    if (!response.isError) {
      throw new Error("Expected error response.");
    }

    expect(response.error.code).toBe("INVALID_ARGUMENT");
    expect(response._meta).toEqual({
      errorCode: "INVALID_ARGUMENT",
      transport: "bridge",
      durationMs: expect.any(Number),
    });
    expectDurationMs(response._meta.durationMs);
  });

  it("validates bridge transport shape at engine construction time", () => {
    expect(() =>
      createCoreEngine({
        bridgeTransport: {
          toolsList: () => ({
            sessionId: "session-f12",
            screenId: "home",
            scopeVersion: 1,
            tools: [],
          }),
        } as unknown as CoreBridgeTransport,
      }),
    ).toThrow("bridgeTransport.toolsCall must be a function.");
  });
});
