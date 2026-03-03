export interface CoreOptions {
  sessionId?: string;
}

export interface CoreEngine {
  readonly sessionId: string;
  registerTool(name: string): void;
  listTools(): string[];
}
