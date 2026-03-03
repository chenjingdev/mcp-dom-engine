import type { CoreListedTool, CoreToolActionDefinition, ScopedToolRegistry, ToolScope, ToolsListItem } from "./types";

const DEFAULT_SESSION_ID = "default";
const DEFAULT_SCREEN_ID = "default";

interface ScopeState {
  version: number;
  tools: Map<string, CoreListedTool>;
}

interface SessionState {
  nextVersion: number;
  scopes: Map<string, ScopeState>;
}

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

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => sortJson(entry));
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const sortedObject: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    sortedObject[key] = sortJson((value as Record<string, unknown>)[key]);
  }
  return sortedObject;
}

function isSameSchema(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }

  if ((left === undefined || left === null) && (right === undefined || right === null)) {
    return true;
  }

  return JSON.stringify(sortJson(left)) === JSON.stringify(sortJson(right));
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

function isSameAction(
  left: CoreToolActionDefinition | undefined,
  right: CoreToolActionDefinition | undefined,
): boolean {
  if (!left && !right) {
    return true;
  }

  if (!left || !right) {
    return false;
  }

  return left.type === right.type && left.execute === right.execute;
}

function isSameTool(left: CoreListedTool, right: CoreListedTool): boolean {
  return (
    left.name === right.name &&
    left.description === right.description &&
    isSameSchema(left.inputSchema, right.inputSchema) &&
    isSameAction(left.action, right.action)
  );
}

function normalizeToolBatch(tools: Iterable<CoreListedTool>): CoreListedTool[] {
  const normalizedTools: CoreListedTool[] = [];
  for (const tool of tools) {
    normalizedTools.push(normalizeTool(tool));
  }
  return normalizedTools;
}

class InMemoryScopedToolRegistry implements ScopedToolRegistry {
  private readonly sessions = new Map<string, SessionState>();

  registerTools(scope: ToolScope, tools: Iterable<CoreListedTool>): number {
    const normalizedScope = this.normalizeScope(scope);
    const normalizedTools = normalizeToolBatch(tools);
    if (normalizedTools.length === 0) {
      return this.getScopeVersion(normalizedScope);
    }

    const { sessionState, scopeState } = this.ensureScopeState(normalizedScope);
    let changed = false;

    for (const normalizedTool of normalizedTools) {
      const previous = scopeState.tools.get(normalizedTool.name);
      if (!previous || !isSameTool(previous, normalizedTool)) {
        changed = true;
        scopeState.tools.set(normalizedTool.name, normalizedTool);
      }
    }

    if (changed) {
      this.bumpScopeVersion(sessionState, scopeState);
    }

    return scopeState.version;
  }

  replaceTools(scope: ToolScope, tools: Iterable<CoreListedTool>): number {
    const normalizedScope = this.normalizeScope(scope);
    const normalizedTools = normalizeToolBatch(tools);
    const nextTools = new Map<string, CoreListedTool>();

    for (const normalizedTool of normalizedTools) {
      nextTools.set(normalizedTool.name, normalizedTool);
    }

    const { sessionState, scopeState } = this.ensureScopeState(normalizedScope);
    const changed = !this.isSameToolMap(scopeState.tools, nextTools);
    if (changed) {
      scopeState.tools = nextTools;
      this.bumpScopeVersion(sessionState, scopeState);
    }

    return scopeState.version;
  }

  clearScreen(scope: ToolScope): number {
    const normalizedScope = this.normalizeScope(scope);
    const { sessionState, scopeState } = this.ensureScopeState(normalizedScope);

    if (scopeState.tools.size > 0) {
      scopeState.tools.clear();
      this.bumpScopeVersion(sessionState, scopeState);
    }

    return scopeState.version;
  }

  listTools(scope: ToolScope): ToolsListItem[] {
    const normalizedScope = this.normalizeScope(scope);
    const scopeState = this.findScopeState(normalizedScope);
    if (!scopeState) {
      return [];
    }

    return [...scopeState.tools.values()].map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: cloneInputSchema(tool.inputSchema ?? null),
    }));
  }

  getTool(scope: ToolScope, name: string): CoreListedTool | null {
    const normalizedScope = this.normalizeScope(scope);
    const normalizedName = normalizeToolName(name);
    const scopeState = this.findScopeState(normalizedScope);
    const tool = scopeState?.tools.get(normalizedName);

    return tool ? cloneTool(tool) : null;
  }

  getScopeVersion(scope: ToolScope): number {
    const normalizedScope = this.normalizeScope(scope);
    const { scopeState } = this.ensureScopeState(normalizedScope);
    return scopeState.version;
  }

  private normalizeScope(scope: ToolScope): ToolScope {
    return {
      sessionId: normalizeScopeValue(scope.sessionId, "Session"),
      screenId: normalizeScopeValue(scope.screenId, "Screen"),
    };
  }

  private findScopeState(scope: ToolScope): ScopeState | undefined {
    const sessionState = this.sessions.get(scope.sessionId);
    return sessionState?.scopes.get(scope.screenId);
  }

  private ensureScopeState(scope: ToolScope): { sessionState: SessionState; scopeState: ScopeState } {
    const sessionState = this.ensureSessionState(scope.sessionId);
    let scopeState = sessionState.scopes.get(scope.screenId);
    if (!scopeState) {
      scopeState = {
        version: this.allocateScopeVersion(sessionState),
        tools: new Map(),
      };
      sessionState.scopes.set(scope.screenId, scopeState);
    }

    return {
      sessionState,
      scopeState,
    };
  }

  private ensureSessionState(sessionId: string): SessionState {
    let sessionState = this.sessions.get(sessionId);
    if (!sessionState) {
      sessionState = {
        nextVersion: 0,
        scopes: new Map(),
      };
      this.sessions.set(sessionId, sessionState);
    }
    return sessionState;
  }

  private allocateScopeVersion(sessionState: SessionState): number {
    const nextVersion = sessionState.nextVersion;
    sessionState.nextVersion += 1;
    return nextVersion;
  }

  private bumpScopeVersion(sessionState: SessionState, scopeState: ScopeState): void {
    scopeState.version = this.allocateScopeVersion(sessionState);
  }

  private isSameToolMap(
    left: Map<string, CoreListedTool>,
    right: Map<string, CoreListedTool>,
  ): boolean {
    if (left.size !== right.size) {
      return false;
    }

    for (const [name, leftTool] of left.entries()) {
      const rightTool = right.get(name);
      if (!rightTool || !isSameTool(leftTool, rightTool)) {
        return false;
      }
    }

    return true;
  }
}

export function createScopedToolRegistry(): ScopedToolRegistry {
  return new InMemoryScopedToolRegistry();
}

export const DEFAULT_SCOPE_IDS = {
  sessionId: DEFAULT_SESSION_ID,
  screenId: DEFAULT_SCREEN_ID,
} as const;
