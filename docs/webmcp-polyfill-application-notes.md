# W3C 논의 기반 WebMCP Polyfill 적용 컨셉 4 참고 문서

- 최근 업데이트: 2026-03-03
- 문서 성격: 구현 가이드가 아니라, **우리 프로젝트에 polyfill을 적용할지/어떻게 적용할지 판단하기 위한 참고 기준**
- 적용 범위: `/Users/chenjing/dev/mcp-dom-engine` 저장소

## 1) 문서 목적

이 문서는 다음 3가지를 한 번에 판단하기 위한 기준 문서다.

1. 현재 프로젝트 상태에서 WebMCP polyfill 적용을 시작해도 되는지
2. 적용한다면 어떤 경로(`registerTool` 중심 vs `provideContext` 중심)를 선택할지
3. 구현 전에 어떤 리스크/검증 항목을 고정해야 하는지

비목표:
- 즉시 복붙 가능한 완성 구현 코드 제공
- 브리지 서버/외부 에이전트 전체 아키텍처 확정

## 2) 현재 상태와 목표 상태

### 2-1. 현재 프로젝트 상태 (작성 시점 스냅샷: 2026-03-03)

저장소 파일 점검 기준으로 확인된 사실:

- 루트 파일: `AGENTS.md`, `index.html`, `docs/*`
- 현재 실행 코드 중심: `index.html`
- React/TypeScript 엔트리(`src/main.tsx` 등)나 패키지 설정 파일(`package.json`)은 이 스냅샷에서 확인되지 않음

해석:
- 현재는 “기능 구현 단계”보다 “적용 전략을 먼저 고정해야 하는 단계”에 가깝다.
- 따라서 본 문서는 구체 코드보다 **적용 전 의사결정 기준**을 우선한다.

### 2-2. 목표 상태 (컨셉 4)

컨셉 4의 목표 상태는 아래와 같다.

1. WebMCP를 실험 기능으로 제어 가능하다(기본 OFF, 조건부 ON).
2. 도구 등록/해제 수명주기가 명확하다(등록, 중복 방지, cleanup 보장).
3. `tools/list`, `tools/call` 동작 검증이 가능하다.
4. DOM 대상 미가용/중복 등록/스키마 오류 같은 실패 케이스를 일관된 포맷으로 반환한다.
5. W3C 초안 변경에 대응할 수 있도록 불안정 구간을 분리한다.

## 3) W3C 논의 기반 전제 (컨셉 4에서 채택)

`docs/w3c-webmcp-discussion.md`의 정리 기준을 그대로 사용한다.

확정값(우선 채택):
- `navigator.modelContext`
- `registerTool`
- `unregisterTool`

가드/실험값(고정 동작으로 가정하지 않음):
- `provideContext`
- `clearContext`
- `requestUserInteraction`
- Declarative API 관련 TODO 구간

컨셉 4 해석:
- 기본 경로는 `registerTool`/`unregisterTool` 중심으로 설계한다.
- `provideContext` 계열은 fallback 또는 실험 경로로만 둔다.

## 4) 컨셉 4 적용 구조 (현 상태 기준)

### 4-1. 최소 구조 원칙

1. 초기에는 `index.html` 기반 최소 데모 경로를 우선한다.
2. 프레임워크 종속 구조(React 전용 등)는 현재 상태에서 전제하지 않는다.
3. 도구 등록 로직과 DOM 실행 로직을 분리해 later migration 비용을 줄인다.

### 4-2. 런타임 정책

1. capability check 실패 시 WebMCP 기능을 비활성화한다.
2. tool name 중복은 등록 단계에서 즉시 차단한다.
3. unregister 경로가 실패해도 cleanup 실패가 누적되지 않도록 방어 로깅을 남긴다.

### 4-3. 오류 응답 정책

최소 표준 오류 분류를 먼저 고정한다.

- `TOOL_DUPLICATED`
- `TOOL_NOT_FOUND`
- `TARGET_NOT_AVAILABLE`
- `INVALID_ARGUMENT`
- `ACTION_EXECUTION_FAILED`

원칙:
- 호출 실패는 항상 구조화된 응답으로 통일한다.
- 성공/실패를 호출 측이 기계적으로 판별할 수 있어야 한다.

## 5) 적용 시 고려점 체크리스트 (문서 단독 판단용)

아래 표에서 `No`가 하나라도 있으면 구현 착수 전에 설계 보완이 필요하다.

| 구분 | 확인 질문 | 통과 기준 |
|---|---|---|
| API 안정성 | 현재 구현이 `registerTool` 중심인가? | `provideContext` 미정 알고리즘에 의존하지 않는다. |
| 런타임 게이팅 | WebMCP를 기본 OFF로 둘 수 있는가? | 기능 플래그 또는 명시적 활성 조건이 있다. |
| 수명주기 | 등록/해제 cleanup 흐름이 정의되어 있는가? | mount/unmount(또는 동등 이벤트)마다 정리 규칙이 있다. |
| DOM 실행 | 대상 DOM 미가용 시 처리 규칙이 있는가? | `TARGET_NOT_AVAILABLE`로 일관 응답한다. |
| 입력 검증 | `arguments` 검증 책임이 정해졌는가? | 실행 전에 앱 레이어 검증을 수행한다. |
| 중복/충돌 | tool name 충돌 정책이 있는가? | 네임스페이스 또는 중복 차단 규칙이 있다. |
| 보안 경계 | 외부 agent/iframe 접근 정책이 있는가? | 허용 대상(allowlist) 기준이 있다. |
| 호환성 | 브라우저별 차이를 흡수할 계획이 있는가? | 어댑터 계층 또는 분기 전략이 있다. |
| 관측성 | 호출 추적 단위가 있는가? | 최소 `callId` 단위 로그가 남는다. |
| 롤백 | 비정상 시 즉시 비활성 가능한가? | 실험 기능 OFF로 되돌릴 수 있다. |

## 6) 단계별 적용 제안 (현재 상태 -> 목표 상태)

### 단계 A. 기준 고정 (문서/정책)

- 위 체크리스트 10개 항목을 프로젝트 규칙으로 확정
- 오류 코드/응답 포맷 확정
- 실험 기능 on/off 조건 확정

완료 기준:
- 구현 없이도 Go/No-Go를 문서로 판정 가능

### 단계 B. 최소 실행 경로 (index.html 중심)

- 단일 페이지에서 도구 등록/호출/해제의 최소 흐름 검증
- `tools/list`, `tools/call` 왕복 확인
- DOM 미가용/중복 등록 실패 케이스 확인

완료 기준:
- 성공 1종 + 실패 2종(중복, DOM 미가용) 증적 확보

### 단계 C. 구조 분리 및 확장 준비

- 등록 로직과 DOM 액션 로직 분리
- 브라우저 차이/가드 로직 분리
- 추후 선언형(Declarative) 경로는 실험 모듈로 분리

완료 기준:
- 스펙 변경 시 교체 범위가 한정되도록 경계가 정의됨

## 7) Go / Hold 판정 기준

Go 조건:
1. 체크리스트 10개 항목 모두 통과
2. `registerTool` 중심 흐름으로 동작 증적 확보
3. 실패 응답 표준화 확인

Hold 조건:
1. `provideContext` 동작을 필수 전제로 설계한 경우
2. cleanup/중복 차단 정책이 없는 경우
3. 비활성(롤백) 스위치가 없는 경우

## 8) 참고 자료

- W3C WebMCP Draft: https://webmachinelearning.github.io/webmcp/
- W3C 문서 타입(CG-DRAFT): https://www.w3.org/standards/types/#CG-DRAFT
- 내부 기준 정리: `docs/w3c-webmcp-discussion.md`
- 프로젝트 요구사항: `docs/product-requirements.md`
