# Quickstart: 첫 `tools/call` 성공 (direct 기준)

이 문서는 설치 직후 첫 `tools/call` 성공까지를 가장 단순한 direct 경로로 재현한다.
bridge fallback(F-12)은 이 Quickstart 경로에 포함하지 않는다.

## 사전 조건
- Node.js 20+
- `pnpm`
- 작업 디렉터리: 레포 루트 (`mcp-dom-engine`)

## 1) 설치
```bash
pnpm install
```

## 2) 원커맨드 실행 (권장)
```bash
pnpm run quickstart
```

내부 실행 순서:
1. `pnpm run build`
2. `pnpm node examples/quickstart/direct-first-tools-call.mjs`

## 3) 기대 결과
출력에서 아래 조건이 모두 확인되면 첫 성공 경로가 정상이다.
- `tools/list response`가 출력된다.
- `tools/call response`에서 `isError: false`이다.
- `tools/call response`의 `_meta.transport`가 `"direct"`이다.
- 마지막에 `FIRST_TOOLS_CALL_SUCCESS`가 출력된다.

## 4) 수동 실행 경로
원커맨드 대신 직접 실행하려면:
```bash
pnpm run build
pnpm node examples/quickstart/direct-first-tools-call.mjs
```

## 5) 자동 검증 경로
Quickstart 재현 경로는 테스트 스크립트에도 포함되어 있다.
```bash
pnpm run test
```
`test`는 `vitest run` 다음 `pnpm run test:quickstart`를 실행해
첫 `tools/call` 성공 경로(`_meta.transport=direct`)를 함께 검증한다.

## 샘플 파일
- `examples/quickstart/direct-first-tools-call.mjs`

## 6) 최종 사용자 QA 게이트(F-16)
연결 완료 후 명령 기반 클릭/카운트 Pass 기록이 필요하면 아래 문서를 따른다.
- `docs/final-user-qa.md`
