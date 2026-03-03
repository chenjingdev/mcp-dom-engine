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

### Worktree Isolation Rule (Mandatory)
- All implementation and review work must be done in an isolated Git worktree.
- Never implement directly in the main working directory.
- Each checklist task must use a newly created worktree.
- Do not reuse a previous task’s worktree.

### Per-Task Worktree Process
1. Create a fresh worktree for the current checklist task.
2. Run all sub-agents only inside that worktree.
3. Integrate and validate results in the same worktree.
4. Apply/merge validated results back to the main branch/workspace.
5. Delete the task worktree.
6. Create a brand-new worktree for the next checklist task.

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
- Do not batch-close unchecked items without verification.
- Do not continue using old worktrees or old sub-agents for a new task.
