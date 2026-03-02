import type { ClickableTargetToolOptions } from './types'

export interface RegisteredClickableTarget<TTargetId extends string = string> {
  config: ClickableTargetToolOptions<TTargetId>
  element: HTMLElement | null
}

// 클릭 타겟 정의와 DOM 요소 참조를 메모리에만 보관하는 레지스트리다.
export class ClickableTargetRegistry<TTargetId extends string = string> {
  private readonly targets = new Map<TTargetId, RegisteredClickableTarget<TTargetId>>()

  // 여러 타겟을 한 번에 등록하고 일괄 해제 함수를 반환한다.
  registerTargets(targets: ReadonlyArray<ClickableTargetToolOptions<TTargetId>>): () => void {
    const registeredIds: TTargetId[] = []

    for (const target of targets) {
      this.upsertTarget(target)
      registeredIds.push(target.targetId)
    }

    return () => {
      for (const targetId of registeredIds) {
        this.removeTarget(targetId)
      }
    }
  }

  // 단일 타겟 메타데이터를 추가하거나 갱신한다.
  upsertTarget(target: ClickableTargetToolOptions<TTargetId>): void {
    const existing = this.targets.get(target.targetId)
    this.targets.set(target.targetId, {
      config: target,
      element: existing?.element ?? null,
    })
  }

  // 타겟 ID 기준으로 레지스트리 항목을 제거한다.
  removeTarget(targetId: TTargetId): void {
    this.targets.delete(targetId)
  }

  // 렌더된 DOM 요소를 타겟 ID에 연결하거나 해제한다.
  bindElement(targetId: TTargetId, element: HTMLElement | null): void {
    const target = this.targets.get(targetId)
    if (!target) {
      return
    }
    this.targets.set(targetId, {
      ...target,
      element,
    })
  }

  // 현재 등록된 타겟 스냅샷을 읽기 전용 배열로 반환한다.
  getSnapshot(): ReadonlyArray<RegisteredClickableTarget<TTargetId>> {
    return Array.from(this.targets.values())
  }

  // 타겟 ID로 등록 정보를 조회한다.
  getTarget(targetId: TTargetId): RegisteredClickableTarget<TTargetId> | undefined {
    return this.targets.get(targetId)
  }
}
