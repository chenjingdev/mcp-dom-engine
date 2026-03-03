# 체크리스트

PRD: [docs/product-requirements.md](./product-requirements.md)
절차: 완료 항목만 체크하고 증적 링크를 남긴다.
운영 규칙: [AGENTS.md](../AGENTS.md)에서 관리한다.
수용 기준은 아래 기능 구현 Task의 완료 조건으로 함께 관리한다.

## Task
- [x] F-01 패키지 구조 구현: 단일 npm 패키지 기준으로 Core(React 비종속)와 선택적 React 어댑터 진입점을 분리한다. (증적: [docs/evidence/f-01.md](./evidence/f-01.md))
- [x] F-02 선언형 메타 계약 구현: `data-mcp-name`, `data-mcp-description` 필수 검증과 확장 필드(`data-mcp-*`) 매핑 규칙을 코드로 고정한다. (증적: [docs/evidence/f-02.md](./evidence/f-02.md))
- [x] F-03 빌드 추출 파이프라인 구현: 빌드 시 `data-mcp-*`를 도구 메타로 추출하고 런타임 DOM 자동 스캔/자동등록 경로는 제거한다. (증적: [docs/evidence/f-03.md](./evidence/f-03.md))
- [x] F-04 산출물 메타 제거 구현: production 빌드 결과에서 `data-mcp-*` 문자열이 0건이 되도록 strip 단계를 구현한다. (증적: [docs/evidence/f-04.md](./evidence/f-04.md))
- [x] F-05 `tools/list` 구현: 세션/화면 기준 활성 도구만 노출되도록 레지스트리와 조회 API를 구현한다. (증적: [docs/evidence/f-05.md](./evidence/f-05.md))
- [x] F-06 `tools/call` 디스패처 구현: `name`, `arguments`, `sessionId`, `callId`를 받아 선언된 액션(기본 `click`)을 실행한다. (증적: [docs/evidence/f-06.md](./evidence/f-06.md))
- [x] F-07 인자 스키마 검증 구현: 실행 전에 `inputSchema` 검증을 통과한 호출만 실행하고 실패 시 `INVALID_ARGUMENT`를 반환한다. (증적: [docs/evidence/f-07.md](./evidence/f-07.md))
- [x] F-08 라이프사이클 동기화 구현: mount/unmount/route 전환 시 도구 등록 상태를 동기화하고 stale 호출은 `STALE_TOOL`로 거부한다. (증적: [docs/evidence/f-08.md](./evidence/f-08.md))
- [x] F-09 표준 오류 모델 구현: `TOOL_NOT_FOUND`, `TARGET_NOT_ACTIONABLE`, `SESSION_MISMATCH`, `ACTION_EXECUTION_FAILED`, `POLICY_DENIED`를 일관 응답 형식으로 반환한다. (증적: [docs/evidence/f-09.md](./evidence/f-09.md))
- [x] F-10 클릭 동등성 구현: 버튼 도구 호출이 실제 DOM click 핸들러를 동일 경로로 타고 카운트를 호출당 정확히 `+1` 증가시키도록 보장한다. (증적: [docs/evidence/f-10.md](./evidence/f-10.md))
- [x] F-11 direct 연결 구현: direct 전송 경로를 기본값으로 제공하고 `_meta.transport=direct` 추적값을 노출한다. (증적: [docs/evidence/f-11.md](./evidence/f-11.md))
- [x] F-12 bridge fallback 구현: direct 기준 미달 또는 불가 시 bridge로 자동 전환되고 동일 인터페이스(`tools/list`, `tools/call`)를 유지한다. (증적: [docs/evidence/f-12.md](./evidence/f-12.md))
- [x] F-13 호출 추적 구현: 모든 호출 결과에 `callId`, `durationMs`, `errorCode`, `transport`를 남겨 추적 가능하게 한다. (증적: [docs/evidence/f-13.md](./evidence/f-13.md))
- [x] F-14 동등성 회귀 테스트 구현: `tools/list`와 화면 상태 일치, `tools/call`과 수동 UI 결과 동등성, click `+1` 보장을 자동 테스트로 고정한다. (증적: [docs/evidence/f-14.md](./evidence/f-14.md))
- [x] F-15 Quickstart 샘플 구현: 설치부터 첫 `tools/call` 성공까지 재현 가능한 예제 앱/문서를 제공한다. (증적: [docs/evidence/f-15.md](./evidence/f-15.md))
- [x] F-16 최종 사용자 QA 경로 구현: 연결 완료 후 명령 기반 클릭/카운트 검증을 수행하고 Pass 결과를 남길 수 있게 한다. (증적: [docs/evidence/f-16.md](./evidence/f-16.md))
