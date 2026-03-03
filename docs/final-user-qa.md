# Final User QA: 명령 기반 클릭/카운트 검증 (F-16)

연결 완료 후 최종 사용자 QA 게이트(AC-7)를 재현하는 실행 문서다.
이 경로는 `tools/list` 이후 명령 기반 `tools/call` 클릭을 연속 수행해 카운트가 호출당 정확히 `+1`인지 검증하고,
Pass/Fail 결과를 파일로 남긴다.

## 사전 조건
- Node.js 20+
- `pnpm`
- 작업 디렉터리: 레포 루트 (`mcp-dom-engine`)

## 1) 원커맨드 실행 (권장)
```bash
pnpm run qa:f16
```

내부 실행 순서:
1. `pnpm run build`
2. `pnpm node examples/qa/f16-final-user-qa.mjs`

## 2) 기대 결과
- `tools/list response` 출력에 `counter.increment`가 포함된다.
- `tools/call` 2회가 모두 `isError: false`로 완료된다.
- 각 호출 결과의 `result.increment`가 `1`이다.
- 최종 카운트가 `2`다.
- 마지막에 `F16_FINAL_USER_QA_PASS`가 출력된다.

## 3) Pass/Fail 기록 파일
기본 기록 파일:
- `tmp/f-16-qa-latest.json`

기록 파일(PASS/FAIL 공통)에는 최소 아래 필드가 포함된다.
- `taskId`, `status`, `startedAt`, `finishedAt`
- `callSummaries`(호출별 transport/errorCode/duration/result)
- `finalCount`, `pathLog`
- 실패 시에도 위 필드는 유지되며 값은 `[]` 또는 `null`로 기록되고, `error.message`, `error.details`가 채워진다.

## 4) 사용자 지정 기록 경로
```bash
pnpm run build
pnpm node examples/qa/f16-final-user-qa.mjs --record ./tmp/f-16-qa-result.json
```

기록 파일 생성을 원하지 않으면:
```bash
pnpm run build
pnpm node examples/qa/f16-final-user-qa.mjs --no-record
```

## 5) 증적용 고정 경로 기록
체크리스트 증적 파일 갱신이 필요하면:
```bash
pnpm run qa:f16:evidence
```
기록 경로:
- `docs/evidence/logs/f-16-qa-latest.json`

## 6) 자동 회귀 검증 경로
`pnpm run test`에는 F-16 QA 스모크가 포함된다.
```bash
pnpm run test
```
내부에서 `pnpm run test:qa:f16`이 `--no-record`로 실행되어 작업 트리 오염 없이 회귀를 검증한다.

## 샘플 파일
- `examples/qa/f16-final-user-qa.mjs`
