# W3C WebMCP 개요

- 최근 업데이트: 2026-03-02
- 원문 기준 버전: 2026-02-27 (`Draft Community Group Report`)

## 문서 상태
- WebMCP는 현재 W3C 표준 트랙 문서가 아니라, Web Machine Learning Community Group의 Draft 문서다.
- 즉, 브라우저 구현/함수 시그니처/동작은 이후 변경될 수 있다.

## 참고한 프로젝트와 구조
### 1) `webmachinelearning/webmcp` (W3C WebMCP 명세 저장소)
- 성격: 표준 초안(사양) 중심 저장소
- 구조(문서 관점):
  - Introduction
  - Terminology
  - Security and privacy considerations
  - Accessibility considerations
  - API
    - Navigator 확장
    - ModelContext
    - ModelContextClient
  - Acknowledgements / IDL Index

### 2) `WebMCP-org/npm-packages` (구현/타입 패키지 모노레포)
- 성격: WebMCP 관련 npm 패키지 구현 저장소
- 구조(현재 프로젝트에서 실제 참조한 패키지):
  - `packages/webmcp-polyfill`
    - `dist/index.js`, `dist/index.d.ts` 중심의 런타임 polyfill
  - `packages/webmcp-types`
    - `dist/model-context.d.ts`, `dist/tool.d.ts` 중심의 타입 정의

## W3C가 설명하는 WebMCP의 의도
- 웹앱 기능을 "도구(tool)" 형태로 노출해서 에이전트가 호출할 수 있게 한다.
- 웹앱의 기존 UI/로직/사용자 컨텍스트 안에서 사용자와 에이전트가 협업하도록 한다.
- 서버 백엔드 MCP 서버 대신, 페이지 스크립트에서 도구를 제공하는 브라우저 API를 지향한다.

## 설계 방향(논의 맥락)
- 도구를 발견(discovery) 가능한 형태로 다루려는 방향이 있다.
- 외부 에이전트 연결은 JS 주입보다 상위 레벨 훅을 검토하는 방향이 논의되었다.
- 전역 루트 이름은 `navigator.modelContext`로 정리되었다.

## 현재 초안에서 확인되는 핵심 API 표면
- `navigator.modelContext`
- `ModelContext`
  - `provideContext(options?)`
  - `clearContext()`
  - `registerTool(tool)`
  - `unregisterTool(name)`
- `ModelContextClient`
  - `requestUserInteraction(callback)`

## 구현 시 주의점
- 초안 문서 내 다수 알고리즘 섹션에 `TODO: fill this out.`가 남아 있어, 세부 동작은 아직 고정되지 않았다.
- 따라서 프로젝트 코드는 "핵심 함수 존재 여부 기반(feature detection)"으로 연결하고, 실험용 shim API와 core API를 분리해 다루는 것이 안전하다.

## 참고 링크
- WebMCP 스펙: https://webmachinelearning.github.io/webmcp/
- WebML CG 회의록(2025-10-02): https://www.w3.org/2025/10/02-webmachinelearning-minutes.html
- npm 패키지 모노레포: https://github.com/WebMCP-org/npm-packages
