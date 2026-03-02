import { type RegisterWebMCPToolsOptions, type WebMCPContext, type WebMCPTool } from './types'

interface ProvideContextEntry {
  id: symbol
  tools: WebMCPTool[]
}

interface ProvideContextState {
  entries: ProvideContextEntry[]
}

const PROVIDE_CONTEXT_STATES = new WeakMap<WebMCPContext, ProvideContextState>()

// 동일한 이름의 tool이 중복 등록되지 않도록 사전에 검증한다.
function assertUniqueToolNames(tools: WebMCPTool[]): void {
  const names = new Set<string>()

  for (const tool of tools) {
    if (names.has(tool.name)) {
      throw new Error(`Duplicate tool name configured: ${tool.name}`)
    }
    names.add(tool.name)
  }
}

// registerTool/unregisterTool API를 사용해 툴을 개별 등록하고 cleanup 함수를 만든다.
function registerToolsWithRegistry(context: WebMCPContext, tools: WebMCPTool[]): (() => void) | null {
  if (typeof context.registerTool !== 'function') {
    return null
  }

  const canUnregisterByName = typeof context.unregisterTool === 'function'
  const canFallbackToProvideContext = typeof context.provideContext === 'function'

  // unregister 경로가 이름 기반으로 불가능하면 provideContext fallback으로 위임해 cleanup 신뢰도를 높인다.
  if (!canUnregisterByName && canFallbackToProvideContext) {
    return null
  }

  const cleanups: Array<() => void> = []

  try {
    for (const tool of tools) {
      const registration = context.registerTool(tool)

      if (registration?.unregister) {
        cleanups.push(() => registration.unregister?.())
        continue
      }

      if (canUnregisterByName) {
        cleanups.push(() => context.unregisterTool?.(tool.name))
        continue
      }

      throw new Error(`Tool "${tool.name}" cannot be cleaned up because unregister API is unavailable`)
    }
  } catch (error) {
    for (const cleanup of [...cleanups].reverse()) {
      cleanup()
    }
    throw error
  }

  return () => {
    for (const cleanup of [...cleanups].reverse()) {
      cleanup()
    }
  }
}

// 컨텍스트별 provideContext 스택 상태를 가져오거나 생성한다.
function getProvideContextState(context: WebMCPContext): ProvideContextState {
  const existing = PROVIDE_CONTEXT_STATES.get(context)
  if (existing) {
    return existing
  }

  const created: ProvideContextState = { entries: [] }
  PROVIDE_CONTEXT_STATES.set(context, created)
  return created
}

// 여러 provider가 등록한 tool 목록을 병합해 최종 제공할 목록을 만든다.
function mergeProvidedTools(entries: ReadonlyArray<ProvideContextEntry>): WebMCPTool[] {
  const merged = new Map<string, WebMCPTool>()

  for (const entry of entries) {
    for (const tool of entry.tools) {
      if (merged.has(tool.name)) {
        merged.delete(tool.name)
      }
      merged.set(tool.name, tool)
    }
  }

  return Array.from(merged.values())
}

// 현재 스택 상태를 기반으로 provideContext 또는 clearContext를 적용한다.
function applyProvideContextState(context: WebMCPContext, state: ProvideContextState): void {
  const mergedTools = mergeProvidedTools(state.entries)
  if (mergedTools.length === 0) {
    context.clearContext?.()
    return
  }

  context.provideContext?.({ tools: mergedTools })
}

// provideContext 기반 구현에서 provider 스택을 관리해 언마운트 시 이전 상태를 복원한다.
function registerToolsWithProvideContext(context: WebMCPContext, tools: WebMCPTool[]): (() => void) | null {
  if (typeof context.provideContext !== 'function') {
    return null
  }

  const state = getProvideContextState(context)
  const entryId = Symbol('webmcp-tools-provider')
  state.entries.push({ id: entryId, tools })
  applyProvideContextState(context, state)

  return () => {
    const index = state.entries.findIndex(entry => entry.id === entryId)
    if (index === -1) {
      return
    }

    state.entries.splice(index, 1)
    applyProvideContextState(context, state)

    if (state.entries.length === 0) {
      PROVIDE_CONTEXT_STATES.delete(context)
    }
  }
}

// WebMCP 도구를 현재 브라우저 modelContext에 등록하고 cleanup 함수를 반환한다.
export function registerWebMCPTools(options: RegisterWebMCPToolsOptions): () => void {
  const context = (navigator as Navigator & { modelContext?: WebMCPContext }).modelContext
  if (!context) {
    return () => {}
  }

  assertUniqueToolNames(options.tools)

  const registryCleanup = registerToolsWithRegistry(context, options.tools)
  if (registryCleanup) {
    return registryCleanup
  }

  return registerToolsWithProvideContext(context, options.tools) ?? (() => {})
}
