export interface ToolResponse {
  content: Array<{
    type: 'text'
    text: string
  }>
  isError?: boolean
}

export interface WebMCPClient {
  requestUserInteraction: (callback: () => Promise<unknown>) => Promise<unknown>
}

export interface ToolRegistration {
  unregister?: () => void
}

export interface ToolAnnotations {
  title?: string
  readOnlyHint?: boolean
  destructiveHint?: boolean
  idempotentHint?: boolean
  openWorldHint?: boolean
}

export interface WebMCPTool {
  name: string
  description: string
  inputSchema?: Record<string, unknown>
  annotations?: ToolAnnotations
  execute: (input: Record<string, unknown>, client: WebMCPClient) => Promise<ToolResponse> | ToolResponse
}

export interface ToolMetadataOption {
  name: string
  description: string
  annotations?: ToolAnnotations
}

export interface ClickableTargetToolOptions<TTargetId extends string = string> {
  targetId: TTargetId
  clickTool: ToolMetadataOption
  setActiveTool?: ToolMetadataOption
}

export interface ClickableTargetToolHandlers<TTargetId extends string = string> {
  clickTarget: (targetId: TTargetId, client: WebMCPClient) => Promise<void> | void
  setActiveTarget?: (targetId: TTargetId, client: WebMCPClient) => Promise<void> | void
}

export interface RegisterWebMCPToolsOptions {
  tools: WebMCPTool[]
}

export interface WebMCPContext {
  provideContext?: (options: { tools: WebMCPTool[] }) => void
  clearContext?: () => void
  registerTool?: (tool: WebMCPTool) => ToolRegistration | void
  unregisterTool?: (name: string) => void
}
