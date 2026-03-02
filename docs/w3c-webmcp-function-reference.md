# W3C WebMCP 함수 레퍼런스

- 최근 업데이트: 2026-03-02
- 원문 기준 버전: 2026-02-27 (`Draft Community Group Report`)

## 1) `navigator.modelContext`
### 역할
- WebMCP 기능의 루트 객체다.
- `Navigator`에 `readonly` 속성으로 확장된다.

### 시그니처
```webidl
[SecureContext, SameObject] readonly attribute ModelContext modelContext;
```

## 2) `ModelContext.provideContext(options?)`
### 역할
- 도구 목록을 한 번에 제공한다.
- 문서 설명상 기존 등록 도구를 비우고 새 목록으로 교체하는 의미를 가진다.

### 시그니처
```webidl
undefined provideContext(optional ModelContextOptions options = {});
```

### 관련 타입
```webidl
dictionary ModelContextOptions {
  sequence<ModelContextTool> tools = [];
};
```

## 3) `ModelContext.clearContext()`
### 역할
- 등록된 컨텍스트(도구들)를 전체 해제한다.

### 시그니처
```webidl
undefined clearContext();
```

## 4) `ModelContext.registerTool(tool)`
### 역할
- 도구 1개를 동적으로 추가 등록한다.
- 같은 이름이 이미 있거나 `inputSchema`가 유효하지 않으면 에러를 던진다고 설명되어 있다.

### 시그니처
```webidl
undefined registerTool(ModelContextTool tool);
```

## 5) `ModelContext.unregisterTool(name)`
### 역할
- 이름으로 도구 1개를 등록 해제한다.

### 시그니처
```webidl
undefined unregisterTool(DOMString name);
```

## 6) `ModelContextTool` 및 `ToolAnnotations`
### 역할
- 도구의 메타데이터/입력 스키마/실행 콜백을 정의한다.

### 시그니처
```webidl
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
```

## 7) `ModelContextClient.requestUserInteraction(callback)`
### 역할
- 도구 실행 중 사용자 상호작용이 필요한 흐름을 비동기로 요청한다.

### 시그니처
```webidl
Promise<any> requestUserInteraction(UserInteractionCallback callback);
callback UserInteractionCallback = Promise<any>();
```

## 비고: 표준 core와 테스트/확장 API 구분
- 아래 함수들은 WebMCP core IDL에 없는 항목이다.
  - `listTools()`
  - `executeTool(...)`
  - `callTool(...)`
  - `toolschanged` 이벤트
- 위 항목은 구현체/확장 레이어 또는 테스트 shim에서 제공될 수 있으므로, 표준 core와 분리해 취급해야 한다.

## 참고 링크
- WebMCP 스펙: https://webmachinelearning.github.io/webmcp/
