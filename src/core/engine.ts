import type { CoreEngine, CoreOptions } from "./types";

class InMemoryCoreEngine implements CoreEngine {
  public readonly sessionId: string;
  private readonly tools = new Set<string>();

  constructor(options: CoreOptions = {}) {
    this.sessionId = options.sessionId ?? "default";
  }

  registerTool(name: string): void {
    if (typeof name !== "string") {
      throw new Error("Tool name must be a string.");
    }

    const normalizedName = name.trim();
    if (!normalizedName) {
      throw new Error("Tool name must be a non-empty string.");
    }
    this.tools.add(normalizedName);
  }

  listTools(): string[] {
    return [...this.tools];
  }
}

export function createCoreEngine(options: CoreOptions = {}): CoreEngine {
  return new InMemoryCoreEngine(options);
}
