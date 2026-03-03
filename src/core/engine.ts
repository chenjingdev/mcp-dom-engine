import { createScopedToolRegistry, DEFAULT_SCOPE_IDS } from "./tool-registry";
import type { CoreEngine, CoreListedTool, CoreOptions, ScopedToolRegistry, ToolScope, ToolsListResponse } from "./types";

function resolveScopeId(
  value: string | undefined,
  fallbackValue: string,
  label: "Session" | "Screen",
): string {
  if (value === undefined) {
    return fallbackValue;
  }

  if (typeof value !== "string") {
    throw new Error(`${label} ID must be a string.`);
  }

  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`${label} ID must be a non-empty string.`);
  }

  return normalized;
}

function normalizeScreenId(screenId: string): string {
  if (typeof screenId !== "string") {
    throw new Error("Screen ID must be a string.");
  }

  const normalized = screenId.trim();
  if (!normalized) {
    throw new Error("Screen ID must be a non-empty string.");
  }

  return normalized;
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

class InMemoryCoreEngine implements CoreEngine {
  public readonly sessionId: string;
  public screenId: string;

  private readonly registry: ScopedToolRegistry;

  constructor(options: CoreOptions = {}) {
    this.sessionId = resolveScopeId(options.sessionId, DEFAULT_SCOPE_IDS.sessionId, "Session");
    this.screenId = resolveScopeId(options.screenId, DEFAULT_SCOPE_IDS.screenId, "Screen");
    this.registry = options.registry ?? createScopedToolRegistry();
  }

  registerTool(name: string): void {
    const normalizedName = normalizeToolName(name);

    this.registry.registerTools(this.currentScope(), [
      {
        name: normalizedName,
        description: normalizedName,
      },
    ]);
  }

  registerActiveTools(tools: Iterable<CoreListedTool>): void {
    this.registry.registerTools(this.currentScope(), tools);
  }

  replaceActiveTools(tools: Iterable<CoreListedTool>): void {
    this.registry.replaceTools(this.currentScope(), tools);
  }

  clearActiveTools(): void {
    this.registry.clearScreen(this.currentScope());
  }

  setActiveScreen(screenId: string): void {
    this.screenId = normalizeScreenId(screenId);
  }

  listTools(): string[] {
    return this.registry.listTools(this.currentScope()).map((tool) => tool.name);
  }

  toolsList(): ToolsListResponse {
    return {
      sessionId: this.sessionId,
      screenId: this.screenId,
      tools: this.registry.listTools(this.currentScope()),
    };
  }

  private currentScope(): ToolScope {
    return {
      sessionId: this.sessionId,
      screenId: this.screenId,
    };
  }
}

export function createCoreEngine(options: CoreOptions = {}): CoreEngine {
  return new InMemoryCoreEngine(options);
}
