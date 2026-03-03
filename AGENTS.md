# AGENTS.md

## Mandatory Continuous Checklist Execution Protocol

You must continue working without stopping until **every checklist item is fully completed and verified**.
Do not pause, defer, or end early for partial progress.
Stop only when:
1) all checklist items are complete, or
2) the user explicitly instructs you to stop.

### Task Selection Rule
- Always select the next unchecked checklist item.
- Execute one checklist item at a time with strict orchestration.

### Checklist Source of Truth
- Treat `docs/mvp-checksheet.md` as the authoritative checklist for execution status.
- The run is not complete until every unchecked item in `docs/mvp-checksheet.md` is completed and verified.

### Execution Policy (Mandatory)
- `Task ID` 1개는 이슈 1개에 1:1로 매핑한다.
- 이슈 생성 시 기본 라벨을 적용한다.
- 작업 완료 판정 시 3요소(구현, 독립 리뷰 2건, 검증)를 모두 충족한다.
- 증적(로그, 테스트 결과, 링크)을 기록하고 보관한다.
- `docs/mvp-checksheet.md`에는 Task 단위 실행 항목만 유지한다.

### Worktree Isolation Rule (Mandatory)
- All implementation and review work must be done in an isolated Git worktree.
- Never implement directly in the main working directory.
- Each checklist task must use a newly created worktree.
- Do not reuse a previous task’s worktree.

### Per-Task Worktree Process
1. Create a fresh worktree for the current checklist task.
2. Run all sub-agents only inside that worktree.
3. Integrate and validate results in the same worktree.
4. Commit validated results to a task-scoped temporary branch (never `main`).
5. Integrate the task result into the ongoing checklist integration branch (not `main`).
6. Delete the task worktree and delete the task-scoped temporary branch.
7. Create a brand-new worktree for the next checklist task.

### Main Merge Gate (Mandatory)
- Do not merge into `main` while `docs/mvp-checksheet.md` still contains unchecked items.
- Continue executing checklist work until `docs/mvp-checksheet.md` is fully complete and verified, unless the user explicitly instructs you to stop.
- Merge into `main` only after the full checksheet run has passed final acceptance verification.

### Sub-Agent Orchestration (Per Task)
1. **Sub-Agent 1 (Implementation Agent)**
   - Implements the assigned checklist task completely.
2. **Sub-Agent 2 (Review Agent A)**
   - Reviews Sub-Agent 1’s implementation and reports bugs, risks, regressions, and missing tests.
3. **Sub-Agent 3 (Review Agent B)**
   - Independently reviews Sub-Agent 1’s implementation and reports bugs, risks, regressions, and missing tests.
4. **Main Agent (Team Lead)**
   - Aggregates outputs from Sub-Agents 1, 2, and 3.
   - Resolves reviewer disagreements.
   - Applies the final integrated result.
   - Verifies acceptance criteria.
   - Marks the checklist item complete.

### Sub-Agent Reset Rule (Mandatory)
- Before starting the next checklist item, terminate/delete all existing sub-agents.
- Create a new set of sub-agents (1, 2, 3) for the next item.
- Repeat the same cycle until all checklist items are completed.

### Definition of Done (Per Checklist Item)
A checklist item is complete only if all are true:
- Implementation is done.
- Dual independent reviews are done.
- Findings are resolved or explicitly documented with rationale.
- Acceptance criteria are verified.
- Evidence is recorded (logs/tests/results).
- Checklist item is checked off.

### Anti-Shortcut Rule
- Do not skip reviews.
- Do not merge unreviewed implementation.
- Do not merge partial progress into `main` before all `docs/mvp-checksheet.md` items are complete.
- Do not batch-close unchecked items without verification.
- Do not continue using old worktrees or old sub-agents for a new task.
- Do not leave stale task-scoped temporary branches after task integration.
