import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ClickableTargetRegistry,
  createClickableTargetTools,
  EMPTY_OBJECT_INPUT_SCHEMA,
  registerWebMCPTools,
  textToolResult,
} from './webmcp'
import type { ClickableTargetToolOptions, WebMCPTool } from './webmcp'

type BoxId = 'box-1' | 'box-2' | 'box-3' | 'box-4'

interface BoxesState {
  activeBoxId: BoxId | null
  clickCounts: Record<BoxId, number>
}

const BOX_CONFIGS: ReadonlyArray<ClickableTargetToolOptions<BoxId>> = [
  {
    targetId: 'box-1',
    clickTool: {
      name: 'click_box_1',
      description: 'Click UI element box-1 and increase its click count.',
      annotations: { idempotentHint: false, openWorldHint: false },
    },
    setActiveTool: {
      name: 'set_active_box_1',
      description: 'Set box-1 as active without increasing click count.',
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
  },
  {
    targetId: 'box-2',
    clickTool: {
      name: 'click_box_2',
      description: 'Click UI element box-2 and increase its click count.',
      annotations: { idempotentHint: false, openWorldHint: false },
    },
    setActiveTool: {
      name: 'set_active_box_2',
      description: 'Set box-2 as active without increasing click count.',
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
  },
  {
    targetId: 'box-3',
    clickTool: {
      name: 'click_box_3',
      description: 'Click UI element box-3 and increase its click count.',
      annotations: { idempotentHint: false, openWorldHint: false },
    },
    setActiveTool: {
      name: 'set_active_box_3',
      description: 'Set box-3 as active without increasing click count.',
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
  },
  {
    targetId: 'box-4',
    clickTool: {
      name: 'click_box_4',
      description: 'Click UI element box-4 and increase its click count.',
      annotations: { idempotentHint: false, openWorldHint: false },
    },
    setActiveTool: {
      name: 'set_active_box_4',
      description: 'Set box-4 as active without increasing click count.',
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
  },
]

const INITIAL_COUNTS: Record<BoxId, number> = {
  'box-1': 0,
  'box-2': 0,
  'box-3': 0,
  'box-4': 0,
}

// 앱 상태 조회/초기화용 공통 tool을 생성한다.
function createBoxesStateTools(getState: () => BoxesState, resetBoxes: () => void): WebMCPTool[] {
  return [
    {
      name: 'get_boxes_state',
      description: 'Return current active box and click counts for all boxes.',
      inputSchema: EMPTY_OBJECT_INPUT_SCHEMA,
      execute: async (input, client) => {
        void input
        void client
        return textToolResult(getState())
      },
    },
    {
      name: 'reset_boxes',
      description: 'Reset active box and all click counts to zero.',
      inputSchema: EMPTY_OBJECT_INPUT_SCHEMA,
      execute: async (input, client) => {
        void input
        void client
        resetBoxes()
        return textToolResult({ ok: true, action: 'reset_boxes' })
      },
    },
  ]
}

// 박스 상태를 렌더링하고 WebMCP 도구 등록을 연결하는 루트 컴포넌트다.
export default function App() {
  const [activeBoxId, setActiveBoxId] = useState<BoxId | null>(null)
  const [clickCounts, setClickCounts] = useState<Record<BoxId, number>>(INITIAL_COUNTS)
  const targetRegistryRef = useRef(new ClickableTargetRegistry<BoxId>())

  const stateRef = useRef<BoxesState>({
    activeBoxId: null,
    clickCounts: INITIAL_COUNTS,
  })

  useEffect(() => {
    stateRef.current = {
      activeBoxId,
      clickCounts,
    }
  }, [activeBoxId, clickCounts])

  // 지정한 박스를 클릭 처리하고 active 상태와 클릭 수를 함께 갱신한다.
  const clickBox = useCallback((boxId: BoxId) => {
    setActiveBoxId(boxId)
    setClickCounts(prev => ({
      ...prev,
      [boxId]: prev[boxId] + 1,
    }))
  }, [])

  // 클릭 수 증가 없이 active 박스만 변경한다.
  const setActiveBox = useCallback((boxId: BoxId) => {
    setActiveBoxId(boxId)
  }, [])

  // active 상태와 클릭 수를 초기값으로 되돌린다.
  const resetBoxes = useCallback(() => {
    setActiveBoxId(null)
    setClickCounts(INITIAL_COUNTS)
  }, [])

  // 초기 타겟 메타데이터를 메모리 레지스트리에 등록한다.
  useEffect(() => {
    return targetRegistryRef.current.registerTargets(BOX_CONFIGS)
  }, [])

  // 각 버튼 DOM 요소를 메모리 레지스트리에 연결한다.
  const bindTargetElement = useCallback((targetId: BoxId, element: HTMLButtonElement | null) => {
    targetRegistryRef.current.bindElement(targetId, element)
  }, [])

  // 현재 UI 상태를 기반으로 MCP tool 목록을 생성해 modelContext에 등록한다.
  useEffect(() => {
    const stateTools = createBoxesStateTools(() => stateRef.current, resetBoxes)
    const targetConfigs = targetRegistryRef.current.getSnapshot().map(target => target.config)
    const targetTools: WebMCPTool[] = createClickableTargetTools(
      targetConfigs,
      {
        clickTarget: targetId => {
          clickBox(targetId)
        },
        setActiveTarget: targetId => {
          setActiveBox(targetId)
        },
      },
    )

    return registerWebMCPTools({
      tools: [...stateTools, ...targetTools],
    })
  }, [clickBox, resetBoxes, setActiveBox])

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_10%_20%,#eef8ff_0%,#f4f8f5_40%,#f8f5ff_100%)] p-4 text-[#18212f] sm:p-8">
      <header className="mb-6">
        <h1 className="m-0 text-[2rem] font-bold tracking-[-0.02em]">webmcp-orbit</h1>
        <p className="mt-[0.35rem] text-[#425163]">4개의 클릭 가능한 박스와 WebMCP tool provider MVP</p>
      </header>

      <section className="grid grid-cols-2 gap-4 max-[680px]:grid-cols-1" aria-label="clickable-boxes">
        {BOX_CONFIGS.map(boxConfig => (
          <button
            key={boxConfig.targetId}
            className={`flex min-h-[140px] cursor-pointer flex-col items-start justify-center rounded-2xl border border-[#ccd8e5] bg-white/70 p-4 text-left shadow-[0_10px_25px_rgba(18,29,45,0.08)] transition-[transform,border-color,box-shadow,background] duration-150 ease-out hover:-translate-y-[2px] hover:border-[#6a8cff] ${
              activeBoxId === boxConfig.targetId
                ? 'border-[#2f6bff] bg-[linear-gradient(180deg,#eef3ff_0%,#f7f9ff_100%)] shadow-[0_12px_30px_rgba(47,107,255,0.24)]'
                : ''
            }`}
            onClick={() => clickBox(boxConfig.targetId)}
            type="button"
            ref={element => {
              bindTargetElement(boxConfig.targetId, element)
            }}
          >
            <span className="text-[1.1rem] font-bold">{boxConfig.targetId}</span>
            <span className="mt-[0.4rem] text-[#4f6078]">clicks: {clickCounts[boxConfig.targetId]}</span>
          </button>
        ))}
      </section>

      <section className="mt-5 flex items-center justify-between gap-4" aria-live="polite">
        <div>active: {activeBoxId ?? 'none'}</div>
        <button
          className="cursor-pointer rounded-[10px] border border-[#ccd8e5] bg-white px-[0.85rem] py-[0.55rem] font-semibold transition-colors duration-150 hover:border-[#7f92aa]"
          type="button"
          onClick={resetBoxes}
        >
          reset
        </button>
      </section>
    </main>
  )
}
