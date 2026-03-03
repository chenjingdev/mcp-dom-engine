import { describe, expect, it } from "vitest";

import { createCoreEngine, createScopedToolRegistry } from "../src/index";

describe("F-05 tools/list scoped registry", () => {
  it("returns tools/list response with sessionId and active screen tools", () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });

    engine.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
      },
      {
        name: "counter.set",
        description: "Set counter value",
        inputSchema: {
          type: "object",
          properties: {
            value: { type: "number" },
          },
          required: ["value"],
        },
      },
    ]);

    expect(engine.toolsList()).toEqual({
      sessionId: "session-a",
      screenId: "home",
      scopeVersion: expect.any(Number),
      tools: [
        {
          name: "counter.increment",
          description: "Increment counter",
          inputSchema: null,
        },
        {
          name: "counter.set",
          description: "Set counter value",
          inputSchema: {
            type: "object",
            properties: {
              value: { type: "number" },
            },
            required: ["value"],
          },
        },
      ],
    });
  });

  it("does not expose tools from different screens", () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });

    engine.replaceActiveTools([
      {
        name: "home.refresh",
        description: "Refresh home page",
      },
    ]);

    engine.setActiveScreen("settings");
    engine.replaceActiveTools([
      {
        name: "settings.save",
        description: "Save settings",
      },
    ]);

    expect(engine.toolsList()).toEqual({
      sessionId: "session-a",
      screenId: "settings",
      scopeVersion: expect.any(Number),
      tools: [
        {
          name: "settings.save",
          description: "Save settings",
          inputSchema: null,
        },
      ],
    });

    expect(engine.listTools()).toEqual(["settings.save"]);
  });

  it("does not expose tools from different sessions with shared registry", () => {
    const registry = createScopedToolRegistry();
    const sessionAEngine = createCoreEngine({ sessionId: "session-a", screenId: "home", registry });
    const sessionBEngine = createCoreEngine({ sessionId: "session-b", screenId: "home", registry });

    sessionAEngine.replaceActiveTools([
      {
        name: "a.tool",
        description: "Session A tool",
      },
    ]);

    sessionBEngine.replaceActiveTools([
      {
        name: "b.tool",
        description: "Session B tool",
      },
    ]);

    expect(sessionAEngine.toolsList()).toEqual({
      sessionId: "session-a",
      screenId: "home",
      scopeVersion: expect.any(Number),
      tools: [
        {
          name: "a.tool",
          description: "Session A tool",
          inputSchema: null,
        },
      ],
    });

    expect(sessionBEngine.toolsList()).toEqual({
      sessionId: "session-b",
      screenId: "home",
      scopeVersion: expect.any(Number),
      tools: [
        {
          name: "b.tool",
          description: "Session B tool",
          inputSchema: null,
        },
      ],
    });
  });

  it("does not expose removed screen tools", () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });

    engine.replaceActiveTools([
      {
        name: "home.refresh",
        description: "Refresh home page",
      },
    ]);

    engine.clearActiveTools();

    expect(engine.toolsList()).toEqual({
      sessionId: "session-a",
      screenId: "home",
      scopeVersion: expect.any(Number),
      tools: [],
    });
    expect(engine.listTools()).toEqual([]);
  });

  it("supports register, replace, and clear lifecycle on active screen", () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });

    engine.registerActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
      },
    ]);

    engine.registerActiveTools([
      {
        name: "counter.reset",
        description: "Reset counter",
      },
    ]);

    expect(engine.listTools()).toEqual(["counter.increment", "counter.reset"]);

    engine.replaceActiveTools([
      {
        name: "counter.set",
        description: "Set counter",
      },
    ]);

    expect(engine.listTools()).toEqual(["counter.set"]);

    engine.clearActiveTools();
    expect(engine.listTools()).toEqual([]);
  });

  it("keeps screen isolation across multiple engines in the same session", () => {
    const registry = createScopedToolRegistry();
    const homeEngine = createCoreEngine({ sessionId: "session-a", screenId: "home", registry });
    const settingsEngine = createCoreEngine({ sessionId: "session-a", screenId: "settings", registry });

    homeEngine.replaceActiveTools([
      {
        name: "home.refresh",
        description: "Refresh home page",
      },
    ]);
    settingsEngine.replaceActiveTools([
      {
        name: "settings.save",
        description: "Save settings",
      },
    ]);

    expect(homeEngine.toolsList().tools.map((tool) => tool.name)).toEqual(["home.refresh"]);
    expect(settingsEngine.toolsList().tools.map((tool) => tool.name)).toEqual(["settings.save"]);
  });

  it("returns defensive copies of input schema data", () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const schema = {
      type: "object",
      properties: {
        value: { type: "number" },
      },
    };

    engine.replaceActiveTools([
      {
        name: "counter.set",
        description: "Set counter value",
        inputSchema: schema,
      },
    ]);

    schema.properties.value.type = "string";
    const firstList = engine.toolsList();
    expect(firstList.tools[0]?.inputSchema).toEqual({
      type: "object",
      properties: {
        value: { type: "number" },
      },
    });

    if (firstList.tools[0] && firstList.tools[0].inputSchema && typeof firstList.tools[0].inputSchema === "object") {
      (firstList.tools[0].inputSchema as { properties: { value: { type: string } } }).properties.value.type = "string";
    }

    const secondList = engine.toolsList();
    expect(secondList.tools[0]?.inputSchema).toEqual({
      type: "object",
      properties: {
        value: { type: "number" },
      },
    });
  });

  it("keeps tools/list state and scopeVersion in sync across lifecycle transitions", () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });

    expect(engine.toolsList()).toMatchObject({
      screenId: "home",
      scopeVersion: 0,
      tools: [],
    });

    engine.replaceActiveTools([
      {
        name: "home.refresh",
        description: "Refresh home page",
      },
    ]);

    expect(engine.toolsList()).toMatchObject({
      screenId: "home",
      scopeVersion: 1,
      tools: [
        {
          name: "home.refresh",
          description: "Refresh home page",
          inputSchema: null,
        },
      ],
    });

    engine.setActiveScreen("settings");
    expect(engine.toolsList()).toMatchObject({
      screenId: "settings",
      scopeVersion: 2,
      tools: [],
    });

    engine.replaceActiveTools([
      {
        name: "settings.save",
        description: "Save settings",
      },
    ]);
    expect(engine.toolsList()).toMatchObject({
      screenId: "settings",
      scopeVersion: 3,
      tools: [
        {
          name: "settings.save",
          description: "Save settings",
          inputSchema: null,
        },
      ],
    });

    engine.clearActiveTools();
    expect(engine.toolsList()).toMatchObject({
      screenId: "settings",
      scopeVersion: 4,
      tools: [],
    });
  });

  it("syncs scopeVersion across shared registry engines for the same scope", () => {
    const registry = createScopedToolRegistry();
    const engineA = createCoreEngine({ sessionId: "session-a", screenId: "home", registry });
    const engineB = createCoreEngine({ sessionId: "session-a", screenId: "home", registry });

    expect(engineA.toolsList().scopeVersion).toBe(0);
    expect(engineB.toolsList().scopeVersion).toBe(0);

    engineA.replaceActiveTools([
      {
        name: "counter.increment",
        description: "Increment counter",
      },
    ]);

    expect(engineA.toolsList().scopeVersion).toBe(engineB.toolsList().scopeVersion);
    expect(engineB.toolsList().tools.map((tool) => tool.name)).toEqual(["counter.increment"]);
  });

  it("keeps registerActiveTools atomic when one tool is invalid", () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const before = engine.toolsList();

    expect(() =>
      engine.registerActiveTools([
        {
          name: "counter.increment",
          description: "Increment counter",
        },
        {
          name: "   ",
          description: "Invalid tool",
        } as unknown as { name: string; description: string },
      ]),
    ).toThrow("Tool name must be a non-empty string.");

    expect(engine.toolsList()).toEqual(before);
  });

  it("does not bump scopeVersion for no-op lifecycle operations", () => {
    const engine = createCoreEngine({ sessionId: "session-a", screenId: "home" });
    const initialVersion = engine.toolsList().scopeVersion;

    engine.registerActiveTools([]);
    engine.replaceActiveTools([]);
    engine.clearActiveTools();
    engine.setActiveScreen("home");

    expect(engine.toolsList().scopeVersion).toBe(initialVersion);
  });
});
