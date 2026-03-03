import { useMemo } from "react";

import { createCoreEngine } from "./core/engine";
import type { CoreEngine, CoreOptions } from "./core/types";

export function useMcpDomEngine(options: CoreOptions = {}): CoreEngine {
  return useMemo(() => createCoreEngine(options), [options.sessionId]);
}

export { createCoreEngine };
export type { CoreEngine, CoreOptions };
