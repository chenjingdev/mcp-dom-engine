import type { ClickableTargetToolHandlers, ClickableTargetToolOptions, ToolResponse, WebMCPTool } from './types'

export const EMPTY_OBJECT_INPUT_SCHEMA = {
  type: 'object',
  properties: {},
  additionalProperties: false,
} as const

// MCP CallToolResult 포맷의 텍스트 응답을 생성한다.
export function textToolResult(payload: unknown, isError = false): ToolResponse {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    ...(isError ? { isError: true } : {}),
  }
}

// 클릭 가능한 타겟 메타데이터를 MCP tool 정의 목록으로 변환한다.
export function createClickableTargetTools<TTargetId extends string>(
  targets: ReadonlyArray<ClickableTargetToolOptions<TTargetId>>,
  handlers: ClickableTargetToolHandlers<TTargetId>,
): WebMCPTool[] {
  return targets.flatMap(target => {
    const tools: WebMCPTool[] = [
      {
        name: target.clickTool.name,
        description: target.clickTool.description,
        annotations: target.clickTool.annotations,
        inputSchema: EMPTY_OBJECT_INPUT_SCHEMA,
        execute: async (input, client) => {
          void input
          await handlers.clickTarget(target.targetId, client)
          return textToolResult({
            ok: true,
            action: 'click_target',
            targetId: target.targetId,
            toolName: target.clickTool.name,
          })
        },
      },
    ]

    if (target.setActiveTool && handlers.setActiveTarget) {
      tools.push({
        name: target.setActiveTool.name,
        description: target.setActiveTool.description,
        annotations: target.setActiveTool.annotations,
        inputSchema: EMPTY_OBJECT_INPUT_SCHEMA,
        execute: async (input, client) => {
          void input
          await handlers.setActiveTarget?.(target.targetId, client)
          return textToolResult({
            ok: true,
            action: 'set_active_target',
            targetId: target.targetId,
            toolName: target.setActiveTool?.name,
          })
        },
      })
    }

    return tools
  })
}
