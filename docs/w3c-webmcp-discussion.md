# W3C WebMCP 논의 현황 정리 (진행중 초안)

- 문서 성격: **W3C WebMCP 관련 공개 논의/회의/이슈를 추적하기 위한 현황 문서**
- 기준 시점: **2026-03-03 (UTC)**
- 범위: Draft CG Report 본문, W3C WebML CG 회의록, GitHub 이슈/PR
- 비범위: 구현팀 내부 규정(MUST/SHOULD/AVOID) 제시

## 1) 현재 문서 상태 (W3C 기준)

| 항목 | 현재 값 | 해석 |
|---|---|---|
| 문서 트랙 | Draft Community Group Report | 정식 W3C Standards Track 문서가 아니며, 변경 가능성이 큼 |
| 문서 일자 | 2026-03-02 | 이 날짜의 초안 스냅샷을 기준으로 논의 추적 |
| SOTD 상태 | 초안/논의 진행 중 상태 명시 | 구현 고정값보다는 논의 흐름 확인이 우선 |

**출처**
- WebMCP Draft CG Report: https://webmachinelearning.github.io/webmcp/
- SOTD: https://webmachinelearning.github.io/webmcp/#sotd
- W3C 문서 타입(CG Draft): https://www.w3.org/standards/types/#CG-DRAFT
- WebML Community Group: https://www.w3.org/groups/cg/webmachinelearning/

## 2) 초안에 포함된 API/IDL 스냅샷

### 2.1 현재 초안의 IDL 골격

```webidl
partial interface Navigator {
  [SecureContext, SameObject] readonly attribute ModelContext modelContext;
};

[Exposed=Window, SecureContext]
interface ModelContext {
  undefined provideContext(optional ModelContextOptions options = {});
  undefined clearContext();
  undefined registerTool(ModelContextTool tool);
  undefined unregisterTool(DOMString name);
};

dictionary ModelContextOptions {
  sequence<ModelContextTool> tools = [];
};

dictionary ModelContextTool {
  required DOMString name;
  required DOMString description;
  object inputSchema;
  required ToolExecuteCallback execute;
  ToolAnnotations annotations;
};

dictionary ToolAnnotations {
  boolean readOnlyHint;
};

callback ToolExecuteCallback = Promise<any>(object input, ModelContextClient client);

[Exposed=Window, SecureContext]
interface ModelContextClient {
  Promise<any> requestUserInteraction(UserInteractionCallback callback);
};

callback UserInteractionCallback = Promise<any>();
```

### 2.2 메서드별 명세 성숙도(초안 기준)

| API | 문서화 상태 | 비고 |
|---|---|---|
| `navigator.modelContext` | 정의됨 | `SecureContext`, `SameObject` 어트리뷰트 포함 |
| `registerTool(tool)` | 알고리즘 서술 존재 | 중복/빈 값/직렬화 실패 관련 예외 경로가 명시됨 |
| `unregisterTool(name)` | 알고리즘 서술 존재 | 미등록 이름 처리 경로가 명시됨 |
| `provideContext(options)` | 시그니처는 존재, 단계 알고리즘 TODO | 동작 semantics 고정 전 단계 |
| `clearContext()` | 시그니처는 존재, 단계 알고리즘 TODO | 동작 semantics 고정 전 단계 |
| `requestUserInteraction(callback)` | 시그니처는 존재, 단계 알고리즘 TODO | 호출/권한/UX 흐름이 논의 중 |

**출처**
- Navigator 확장: https://webmachinelearning.github.io/webmcp/#navigator-extension
- ModelContext 인터페이스: https://webmachinelearning.github.io/webmcp/#model-context-container
- ModelContextOptions/Tool/Annotations: https://webmachinelearning.github.io/webmcp/#model-context-options
- `registerTool` 알고리즘: https://webmachinelearning.github.io/webmcp/#dom-modelcontext-registertool
- `unregisterTool` 알고리즘: https://webmachinelearning.github.io/webmcp/#dom-modelcontext-unregistertool
- `provideContext`: https://webmachinelearning.github.io/webmcp/#dom-modelcontext-providecontext
- `clearContext`: https://webmachinelearning.github.io/webmcp/#dom-modelcontext-clearcontext
- `requestUserInteraction`: https://webmachinelearning.github.io/webmcp/#dom-modelcontextclient-requestuserinteraction

## 3) 미완성/TODO로 표시된 영역

| 영역 | 초안 표기 | 연결 논의 |
|---|---|---|
| `provideContext` 메서드 알고리즘 | TODO | 컨텍스트 갱신/병합 의미가 이슈로 이어짐 |
| `clearContext` 메서드 알고리즘 | TODO | 삭제 범위/부작용 정의 논의 필요 |
| `requestUserInteraction` 메서드 알고리즘 | TODO | 사용자 상호작용/권한 모델 논의 중 |
| Declarative WebMCP | 섹션 전체가 TODO로 명시 | 별도 explainer PR에서 구체화 진행 |
| Declarative JSON Schema 합성 | TODO | 선언형 도구 기술 방식 확정 전 단계 |
| Security Considerations | 본문 미성숙 | 경계/허용정책/클로버링 이슈와 연동 |
| Privacy Considerations | 본문 미성숙 | 데이터 노출 범위 관련 추가 논의 필요 |
| Accessibility Considerations | 본문 미성숙 | 사용자 상호작용 모델 확정 후 정교화 필요 |

**출처**
- Declarative API 섹션: https://webmachinelearning.github.io/webmcp/#declarative-api
- Declarative explainer PR: https://github.com/webmachinelearning/webmcp/pull/76

## 4) 회의/변경 타임라인 (확인 가능한 공개 기록)

| 날짜 | 주제 | 공개 기록 요지 | 상태 |
|---|---|---|---|
| 2025-10-02 | discovery | 회의록에 tools를 discovery 메커니즘 일부로 보는 결의가 기록됨 | 후속 이슈에서 상세화 진행 |
| 2025-10-02 | external hooks | 회의록에 외부 agent 연동 관련 higher-level hooks 검토 기록이 남아 있음 | 관련 이슈 추적 중 |
| 2025-10-02 | `navigator.modelContext` 명칭 | 회의록 결의 이후 `Navigator.modelContext` 초기화 PR 병합 | 초안 반영 진행 |
| 2026-02-05 | Declarative/`outputSchema` | 회의록에 Declarative/스키마 관련 논의 기록 | 세부 사양은 계속 조정 중 |
| 2026-02-19 | allowlist | 회의록에 allowlist 전용 이슈 개설 결의 기록 | 이슈 #116 오픈 |
| 2026-02-20 | `provideContext` overwrite 리스크 | 동일 환경에서의 툴 덮어쓰기 우려 이슈 제기 | 이슈 #101 오픈 |
| 2026-02-27 | iframe 경계 | iframe/상위 컨텍스트 툴 접근 범위 논의 지속 | 관련 이슈 오픈 |

**출처**
- 2025-10-02 회의록: https://www.w3.org/2025/10/02-webmachinelearning-minutes.html
- discovery 결의 앵커: https://www.w3.org/2025/10/02-webmachinelearning-minutes.html#da4c
- external hooks 결의 앵커: https://www.w3.org/2025/10/02-webmachinelearning-minutes.html#2307
- `navigator.modelContext` 결의 앵커: https://www.w3.org/2025/10/02-webmachinelearning-minutes.html#ff5b
- `Navigator.modelContext` 초기화 PR: https://github.com/webmachinelearning/webmcp/pull/98
- 2026-02-05 회의록: https://www.w3.org/2026/02/05-webmachinelearning-minutes.html
- 2026-02-19 회의록(allowlist): https://www.w3.org/2026/02/19-webmachinelearning-minutes.html#206a
- 2026-02-27 회의록: https://www.w3.org/2026/02/27-webmachinelearning-minutes.html

## 5) 쟁점별 이슈/PR 맵

### 5.1 discovery / 도구 노출 모델
- 이슈: https://github.com/webmachinelearning/webmcp/issues/8
- 관련 회의 결의: https://www.w3.org/2025/10/02-webmachinelearning-minutes.html#da4c

### 5.2 외부 에이전트 연동 및 경계
- external client: https://github.com/webmachinelearning/webmcp/issues/23
- in-page agent API: https://github.com/webmachinelearning/webmcp/issues/51
- external hooks 결의와 연결 코멘트: https://github.com/webmachinelearning/webmcp/issues/16#issuecomment-3362100779

### 5.3 allowlist / 정책 제어
- allowlist 이슈: https://github.com/webmachinelearning/webmcp/issues/116
- allowlist 결의(2026-02-19): https://www.w3.org/2026/02/19-webmachinelearning-minutes.html#206a

### 5.4 `provideContext` semantics / overwrite
- overwrite 리스크 이슈: https://github.com/webmachinelearning/webmcp/issues/101
- 메서드 초안 앵커: https://webmachinelearning.github.io/webmcp/#dom-modelcontext-providecontext

### 5.5 iframe/상위 컨텍스트 접근 범위
- 이슈 #57: https://github.com/webmachinelearning/webmcp/issues/57
- 이슈 #117: https://github.com/webmachinelearning/webmcp/issues/117

### 5.6 스키마/검증/메타데이터 확장
- validation 논점: https://github.com/webmachinelearning/webmcp/issues/92
- annotations 확장 논의: https://github.com/webmachinelearning/webmcp/issues/119
- readOnlyHint default 논의 PR: https://github.com/webmachinelearning/webmcp/pull/123

## 6) 빠른 참조 링크

### 스펙/문서
- WebMCP Draft CG Report: https://webmachinelearning.github.io/webmcp/
- SOTD: https://webmachinelearning.github.io/webmcp/#sotd
- Declarative API: https://webmachinelearning.github.io/webmcp/#declarative-api
- CG Draft 타입 설명: https://www.w3.org/standards/types/#CG-DRAFT

### 주요 PR
- `Navigator.modelContext` 초기화: https://github.com/webmachinelearning/webmcp/pull/98
- Declarative API explainer: https://github.com/webmachinelearning/webmcp/pull/76
- readOnlyHint default: https://github.com/webmachinelearning/webmcp/pull/123
- Chromium note 제거 제안: https://github.com/webmachinelearning/webmcp/pull/124

### 회의 운영/일정
- WebML CG 캘린더: https://www.w3.org/groups/cg/webmachinelearning/calendar/
- 회의 아젠다 저장소: https://github.com/webmachinelearning/meetings/tree/main/telcons

## 7) 문서 사용 원칙

- 이 문서는 **논의 추적용**이며, 확정 규범 문서가 아니다.
- 같은 항목이라도 회의록/이슈/PR 업데이트에 따라 해석이 바뀔 수 있다.
- 인용 시에는 가능하면 날짜가 포함된 회의록 또는 특정 이슈/PR 링크를 함께 남긴다.
