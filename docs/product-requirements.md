# 제품 요구사항 문서(PRD): mcp-dom-engine MVP

## 1. 문서 목적
이 문서는 `mcp-dom-engine` MVP의 제품 요구사항, 범위, 수용기준을 정의한다.
구현 순서, 운영 절차, 상세 테스트 단계는 별도 checklist 문서에서 관리한다.

## 2. 제품 정의
기존 웹 UI를 크게 바꾸지 않고 선언형 `data-mcp-*` 속성만으로 MCP 도구를 연결해, 로컬 에이전트(Codex/Claude)가 UI 액션을 안정적으로 호출할 수 있게 하는 단일 npm 패키지.

핵심 원칙:
- 배포 단위는 단일 npm 패키지 1개
- 공개 인터페이스는 선언형 `data-mcp-*`
- Core는 React 비종속, React 어댑터는 선택 제공
- 연결 전략은 direct 우선, 기준 미달 시 bridge fallback

## 3. 문제 정의와 목표
현재 웹 UI를 AI 도구화할 때 다음 문제가 반복된다.
- UI 수동 조작과 MCP 호출 결과 불일치
- 런타임 DOM 수집 중심 접근의 메타 노출 위험
- 프레임워크 결합에 따른 재사용성 저하

MVP 목표:
- 선언형 메타를 빌드 단계에서 추출하고 런타임 메타 노출 제거
- `tools/list`, `tools/call` 결과를 수동 UI 조작과 동등하게 보장
- 프레임워크 비종속 Core 경로를 기본으로 제공

## 4. MVP 범위
포함 범위:
- 선언형 메타(`data-mcp-*`) 정의 및 빌드 추출
- `tools/list`, `tools/call` 기반 로컬 에이전트 호출
- 세션/화면 기준 도구 노출 일관성
- 표준 오류 코드 기반 실패 응답
- direct + bridge 이중 연결 전략
- 버튼 클릭 도구의 DOM click 동등성 및 카운트 `+1` 보장
- 연결 완료 후 사용자 최종 QA 게이트

제외 범위:
- 멀티 패키지 분리 배포
- 원격 에이전트/클라우드 중계 서비스
- 런타임 DOM 자동 크롤링 기반 도구 생성
- 고급 운영 콘솔/대시보드/정책 편집기
- Vue/Svelte 등 다중 어댑터 동시 출시
- 모바일 네이티브 런타임 지원

## 5. 대상 사용자
- 프론트엔드 엔지니어: 기존 UI 구조를 유지하면서 MCP 도구화를 원하는 사용자
- 로컬 에이전트 사용자: 앱 조작 및 검증 자동화를 원하는 사용자

## 6. 핵심 사용자 시나리오
1. 개발자는 UI 요소에 `data-mcp-*`를 선언한다.
2. 빌드 과정에서 메타가 추출되어 도구 목록이 생성된다.
3. 에이전트는 `tools/list`로 도구를 조회하고 `tools/call`로 실행한다.
4. 호출 결과는 수동 UI 실행과 동일해야 한다.
5. 버튼 클릭 도구 호출 시 실제 click 핸들러가 실행되고 카운트가 호출당 정확히 `+1` 증가해야 한다.
6. 연결 완료 후 사용자가 명령 기반 클릭/카운트 QA를 수행하고 Pass/Fail을 기록한다.

## 7. 기능 요구사항 (FR)
- FR-1 (P0) `data-mcp-name`, `data-mcp-description`는 필수이며 누락 시 빌드 실패
- FR-2 (P0) 도구 메타는 빌드 단계에서만 추출하고 런타임 DOM 스캔 자동등록은 지원하지 않음
- FR-3 (P0) production 산출물에는 `data-mcp-*` 문자열이 남지 않아야 함
- FR-4 (P0) `tools/list`는 현재 세션/화면의 활성 도구와 일치해야 함
- FR-5 (P0) `tools/call` 실행 결과는 수동 UI 실행 결과와 동등해야 함
- FR-6 (P0) `arguments`는 선언된 입력 스키마 검증 후에만 실행
- FR-7 (P1) mount/unmount/route 전환 시 도구 등록 상태를 동기화하고 stale 호출을 거부
- FR-8 (P1) 표준 오류 코드 세트를 일관되게 반환
- FR-9 (P1) direct 연결을 기본으로 하며 필요 시 bridge로 fallback
- FR-10 (P0) 버튼 클릭 도구는 실제 DOM click과 동일한 핸들러를 호출하고 카운트를 정확히 `+1` 증가
- FR-11 (P0) 사용자 QA 게이트: 연결 완료 후 사용자 검증(Pass)이 있어야 RC 승격 가능

## 8. 데이터 계약 요구사항
### 8.1 선언형 메타 매핑
| 소스 속성 | 대상 필드 | 필수 | 규칙 |
| --- | --- | --- | --- |
| `data-mcp-name` | `tool.name` | 예 | 세션 내 유일 |
| `data-mcp-description` | `tool.description` | 예 | 사용자 이해 가능한 설명 |
| `data-mcp-action` | `tool.action.type` | 아니오 | 기본값 `click` |
| `data-mcp-input-schema` | `tool.inputSchema` | 아니오 | JSON Schema subset |
| `data-mcp-result-schema` | `tool.resultSchema` | 아니오 | JSON Schema subset |
| `data-mcp-*` 확장 | `tool.meta.*` | 아니오 | 예약 키 충돌 금지 |

### 8.2 MCP 인터페이스
- `tools/list` 응답은 `sessionId`와 도구 목록(`name`, `description`, `inputSchema`)을 포함해야 함
- `tools/call` 요청은 `sessionId`, `callId`, `name`, `arguments`를 포함해야 함
- `tools/call` 결과는 `callId`, `isError`, `content`, `_meta(durationMs, errorCode, transport)`를 포함해야 함

### 8.3 표준 오류 코드
- `TOOL_NOT_FOUND`
- `INVALID_ARGUMENT`
- `TARGET_NOT_ACTIONABLE`
- `STALE_TOOL`
- `SESSION_MISMATCH`
- `ACTION_EXECUTION_FAILED`
- `POLICY_DENIED`

## 9. 비기능 요구사항 (NFR)
- 성능: `tools/list` p95 200ms 이하, `tools/call` 디스패치 p95 300ms 이하(도메인 로직 시간 제외)
- 안정성: 프로세스 크래시 없이 1,000 연속 호출 처리
- 예측 가능성: 동일 입력에 대해 결과/오류 코드 결정론 유지
- 유지보수성: Core 레이어 React 의존성 0건 유지
- 호환성: 최신 Chrome/Edge/Safari에서 P0 시나리오 동일 동작
- 번들 영향: 도입 후 앱 번들 증가량 gzip 30KB 이하
- 추적성: 모든 호출은 `callId` 기준으로 추적 가능해야 함

## 10. 성공 지표
- 패키지 설치부터 첫 `tools/call` 성공까지의 통합 리드타임 단축
- `tools/list`, `tools/call` 성공률 목표 유지
- UI/MCP 동등성 통과율 유지
- stale tool 발생률 최소화
- 보안 정책 위반 0건

지표의 측정 절차, 운영 임계치, 단계별 운영 기준은 별도 checklist 문서에서 관리한다.

## 11. 최종 수용기준 (Acceptance Criteria)
- AC-1 선언형 메타 작성 후 빌드 시 산출물에서 `data-mcp-*` 문자열이 0건이어야 한다.
- AC-2 `tools/list` 응답은 현재 세션/화면의 도구 상태와 1:1 일치해야 한다.
- AC-3 `tools/call` 결과는 수동 UI 실행과 동등해야 하며, 버튼 클릭 도구 호출 시 카운트는 호출당 정확히 `+1` 증가해야 한다.
- AC-4 실패 케이스에서 표준 오류 코드가 일관되게 반환되어야 한다.
- AC-5 `callId` 기반 호출 추적이 가능해야 한다.
- AC-6 direct/bridge 경로 중 최소 1개는 제품 기준을 충족하고, 기준 미달 시 fallback이 동작해야 한다.
- AC-7 연결 완료 후 사용자가 명령 기반 클릭/카운트 QA를 수행해 Pass해야 한다.
