import type { CoreListedTool, CoreToolActionDefinition, ScopedToolRegistry, ToolScope, ToolsListItem } from "./types";

const DEFAULT_SESSION_ID = "default";
const DEFAULT_SCREEN_ID = "default";

function normalizeScopeValue(value: string, label: "Session" | "Screen"): string {
  if (typeof value !== "string") {
    throw new Error(`${label} ID must be a string.`);
  }

  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`${label} ID must be a non-empty string.`);
  }

  return normalized;
}

function cloneInputSchema<T>(inputSchema: T): T {
  if (inputSchema === null || inputSchema === undefined) {
    return inputSchema;
  }

  if (typeof globalThis.structuredClone === "function") {
    return globalThis.structuredClone(inputSchema);
  }

  return JSON.parse(JSON.stringify(inputSchema)) as T;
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

function normalizeActionType(type: string | undefined): string | undefined {
  if (type === undefined) {
    return undefined;
  }

  if (typeof type !== "string") {
    throw new Error("Tool action type must be a string when provided.");
  }

  const normalizedType = type.trim();
  if (!normalizedType) {
    throw new Error("Tool action type must be a non-empty string when provided.");
  }

  return normalizedType;
}

function normalizeAction(action: CoreToolActionDefinition | undefined, toolName: string): CoreToolActionDefinition | undefined {
  if (action === undefined) {
    return undefined;
  }

  if (!action || typeof action !== "object") {
    throw new Error(`Tool "${toolName}" action must be an object.`);
  }

  if (typeof action.execute !== "function") {
    throw new Error(`Tool "${toolName}" action.execute must be a function.`);
  }

  return {
    type: normalizeActionType(action.type),
    execute: action.execute,
  };
}

function cloneAction(action: CoreToolActionDefinition | undefined): CoreToolActionDefinition | undefined {
  if (!action) {
    return undefined;
  }

  return {
    type: action.type,
    execute: action.execute,
  };
}

function cloneTool(tool: CoreListedTool): CoreListedTool {
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: cloneInputSchema(tool.inputSchema),
    action: cloneAction(tool.action),
  };
}

function normalizeTool(tool: CoreListedTool): CoreListedTool {
  if (!tool || typeof tool !== "object") {
    throw new Error("Tool must be an object.");
  }

  const name = typeof tool.name === "string" ? tool.name.trim() : "";
  if (!name) {
    throw new Error("Tool name must be a non-empty string.");
  }

  const description = typeof tool.description === "string" ? tool.description.trim() : "";
  if (!description) {
    throw new Error(`Tool "${name}" description must be a non-empty string.`);
  }

  return {
    name,
    description,
    inputSchema: cloneInputSchema(tool.inputSchema),
    action: normalizeAction(tool.action, name),
  };
}

class InMemoryScopedToolRegistry implements ScopedToolRegistry {
  private readonly toolsBySession = new Map<string, Map<string, Map<string, CoreListedTool>>>();

  registerTools(scope: ToolScope, tools: Iterable<CoreListedTool>): void {
    const normalizedScope = this.normalizeScope(scope);
    const screenTools = this.ensureScreenTools(normalizedScope.sessionId, normalizedScope.screenId);

    for (const tool of tools) {
      const normalizedTool = normalizeTool(tool);
      screenTools.set(normalizedTool.name, normalizedTool);
    }
  }

  replaceTools(scope: ToolScope, tools: Iterable<CoreListedTool>): void {
    const normalizedScope = this.normalizeScope(scope);
    const nextTools = new Map<string, CoreListedTool>();

    for (const tool of tools) {
      const normalizedTool = normalizeTool(tool);
      nextTools.set(normalizedTool.name, normalizedTool);
    }

    const sessionTools = this.ensureSessionTools(normalizedScope.sessionId);
    sessionTools.set(normalizedScope.screenId, nextTools);
  }

  clearScreen(scope: ToolScope): void {
    const normalizedScope = this.normalizeScope(scope);
    const sessionTools = this.toolsBySession.get(normalizedScope.sessionId);

    sessionTools?.delete(normalizedScope.screenId);
    if (sessionTools && sessionTools.size === 0) {
      this.toolsBySession.delete(normalizedScope.sessionId);
    }
  }

  listTools(scope: ToolScope): ToolsListItem[] {
    const normalizedScope = this.normalizeScope(scope);
    const sessionTools = this.toolsBySession.get(normalizedScope.sessionId);
    const screenTools = sessionTools?.get(normalizedScope.screenId);
    if (!screenTools) {
      return [];
    }

    return [...screenTools.values()].map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: cloneInputSchema(tool.inputSchema ?? null),
    }));
  }

  getTool(scope: ToolScope, name: string): CoreListedTool | null {
    const normalizedScope = this.normalizeScope(scope);
    const normalizedName = normalizeToolName(name);
    const sessionTools = this.toolsBySession.get(normalizedScope.sessionId);
    const screenTools = sessionTools?.get(normalizedScope.screenId);
    const tool = screenTools?.get(normalizedName);

    return tool ? cloneTool(tool) : null;
  }

  private normalizeScope(scope: ToolScope): ToolScope {
    return {
      sessionId: normalizeScopeValue(scope.sessionId, "Session"),
      screenId: normalizeScopeValue(scope.screenId, "Screen"),
    };
  }

  private ensureSessionTools(sessionId: string): Map<string, Map<string, CoreListedTool>> {
    let sessionTools = this.toolsBySession.get(sessionId);
    if (!sessionTools) {
      sessionTools = new Map();
      this.toolsBySession.set(sessionId, sessionTools);
    }

    return sessionTools;
  }

  private ensureScreenTools(sessionId: string, screenId: string): Map<string, CoreListedTool> {
    const sessionTools = this.ensureSessionTools(sessionId);

    let screenTools = sessionTools.get(screenId);
    if (!screenTools) {
      screenTools = new Map();
      sessionTools.set(screenId, screenTools);
    }

    return screenTools;
  }
}

export function createScopedToolRegistry(): ScopedToolRegistry {
  return new InMemoryScopedToolRegistry();
}

export const DEFAULT_SCOPE_IDS = {
  sessionId: DEFAULT_SESSION_ID,
  screenId: DEFAULT_SCREEN_ID,
} as const;
