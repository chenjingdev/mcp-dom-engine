/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useId,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
  type RefCallback,
} from 'react'
import { EMPTY_OBJECT_INPUT_SCHEMA, textToolResult } from './clickableTargets'
import { registerWebMCPTools } from './registerTools'
import type { ToolAnnotations, ToolResponse, WebMCPClient, WebMCPTool } from './types'

function createInternalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `mcp-dom-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message
  }
  return String(error)
}

function isToolResponse(value: unknown): value is ToolResponse {
  if (!value || typeof value !== 'object') {
    return false
  }
  const candidate = value as Partial<ToolResponse>
  return Array.isArray(candidate.content)
}

export interface WebMCPDomRefOptions {
  name: string
  description: string
  annotations?: ToolAnnotations
  inputSchema?: Record<string, unknown>
  execute?: (
    input: Record<string, unknown>,
    client: WebMCPClient,
    element: HTMLElement,
  ) => Promise<ToolResponse | unknown> | ToolResponse | unknown
}

interface DomRefEntry {
  id: string
  options: WebMCPDomRefOptions
  element: HTMLElement | null
}

interface WebMCPDOMProviderContextValue {
  upsertDomRef: (id: string, options: WebMCPDomRefOptions) => void
  bindDomElement: (id: string, element: HTMLElement | null) => void
  removeDomRef: (id: string) => void
}

const WebMCPDOMProviderContext = createContext<WebMCPDOMProviderContextValue | null>(null)

function createDomRefTool(entryId: string, entriesRef: MutableRefObject<Map<string, DomRefEntry>>): WebMCPTool {
  return {
    name: entriesRef.current.get(entryId)?.options.name ?? `mcp_dom_${entryId}`,
    description: entriesRef.current.get(entryId)?.options.description ?? 'WebMCP DOM tool',
    annotations: entriesRef.current.get(entryId)?.options.annotations,
    inputSchema: entriesRef.current.get(entryId)?.options.inputSchema ?? EMPTY_OBJECT_INPUT_SCHEMA,
    execute: async (input, client) => {
      const latest = entriesRef.current.get(entryId)
      if (!latest) {
        return textToolResult({ ok: false, error: 'Tool target was removed.' }, true)
      }

      const { element, options } = latest
      if (!element || !element.isConnected) {
        return textToolResult(
          {
            ok: false,
            error: 'Target DOM element is not available.',
            toolName: options.name,
          },
          true,
        )
      }

      if (options.execute) {
        try {
          const result = await options.execute(input, client, element)
          if (isToolResponse(result)) {
            return result
          }
          return textToolResult(result ?? { ok: true, toolName: options.name })
        } catch (error) {
          return textToolResult({ ok: false, error: toErrorMessage(error), toolName: options.name }, true)
        }
      }

      try {
        element.click()
      } catch {
        element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true }))
      }

      return textToolResult({ ok: true, action: 'dom_click', toolName: options.name })
    },
  }
}

export interface WebMCPDOMProviderProps {
  children: ReactNode
  tools?: WebMCPTool[]
}

// DOM ref 기반 tool과 일반 tool을 합쳐 WebMCP에 등록하는 경량 provider다.
export function WebMCPDOMProvider({ children, tools = [] }: WebMCPDOMProviderProps) {
  const entriesRef = useRef(new Map<string, DomRefEntry>())
  const [version, setVersion] = useState(0)

  const bumpVersion = useCallback(() => {
    setVersion(prev => prev + 1)
  }, [])

  const upsertDomRef = useCallback((id: string, options: WebMCPDomRefOptions) => {
    const existing = entriesRef.current.get(id)
    entriesRef.current.set(id, {
      id,
      options,
      element: existing?.element ?? null,
    })
    bumpVersion()
  }, [bumpVersion])

  const bindDomElement = useCallback((id: string, element: HTMLElement | null) => {
    const existing = entriesRef.current.get(id)
    if (!existing) {
      return
    }
    entriesRef.current.set(id, {
      ...existing,
      element,
    })
    bumpVersion()
  }, [bumpVersion])

  const removeDomRef = useCallback((id: string) => {
    if (!entriesRef.current.has(id)) {
      return
    }
    entriesRef.current.delete(id)
    bumpVersion()
  }, [bumpVersion])

  const contextValue = useMemo<WebMCPDOMProviderContextValue>(() => {
    return {
      upsertDomRef,
      bindDomElement,
      removeDomRef,
    }
  }, [bindDomElement, removeDomRef, upsertDomRef])

  useEffect(() => {
    const byName = new Map<string, WebMCPTool>()

    for (const tool of tools) {
      byName.set(tool.name, tool)
    }

    for (const entry of entriesRef.current.values()) {
      if (!entry.options.name.trim()) {
        continue
      }
      byName.set(entry.options.name, createDomRefTool(entry.id, entriesRef))
    }

    return registerWebMCPTools({
      tools: Array.from(byName.values()),
    })
  }, [tools, version])

  return <WebMCPDOMProviderContext.Provider value={contextValue}>{children}</WebMCPDOMProviderContext.Provider>
}

// 클릭 가능한 DOM에 ref만 연결하면 MCP tool 등록이 자동으로 된다.
export function useWebMCPDomRef(options: WebMCPDomRefOptions): RefCallback<HTMLElement> {
  const context = useContext(WebMCPDOMProviderContext)
  const reactId = useId()
  const entryId = useMemo(() => createInternalId() + reactId, [reactId])

  useEffect(() => {
    if (!context) {
      return
    }
    context.upsertDomRef(entryId, options)
  }, [context, entryId, options])

  useEffect(() => {
    if (!context) {
      return
    }
    return () => {
      context.removeDomRef(entryId)
    }
  }, [context, entryId])

  return useCallback(
    (element: HTMLElement | null) => {
      context?.bindDomElement(entryId, element)
    },
    [context, entryId],
  )
}
