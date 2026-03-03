import { useMemo } from "react";

import { createCoreEngine } from "./core/engine";
import { createScopedToolRegistry } from "./core/tool-registry";
import { parseMcpMetaContract, validateMcpMetaContract } from "./core/meta-contract";
import type {
  CoreEngine,
  CoreListedTool,
  CoreOptions,
  ScopedToolRegistry,
  McpJsonSchemaSubset,
  McpMetaAttributes,
  McpMetaContractError,
  McpMetaContractErrorCode,
  McpMetaContractValidationContext,
  McpMetaContractValidationResult,
  McpToolActionContract,
  McpToolContract,
  ParseMcpMetaContractOptions,
  ParseMcpMetaContractResult,
  ToolScope,
  ToolsListItem,
  ToolsListResponse,
} from "./core/types";

export function useMcpDomEngine(options: CoreOptions = {}): CoreEngine {
  return useMemo(
    () => createCoreEngine(options),
    [options.sessionId, options.screenId, options.registry],
  );
}

export { createCoreEngine };
export { createScopedToolRegistry };
export { parseMcpMetaContract, validateMcpMetaContract };
export type {
  CoreEngine,
  CoreListedTool,
  CoreOptions,
  ScopedToolRegistry,
  McpJsonSchemaSubset,
  McpMetaAttributes,
  McpMetaContractError,
  McpMetaContractErrorCode,
  McpMetaContractValidationContext,
  McpMetaContractValidationResult,
  McpToolActionContract,
  McpToolContract,
  ParseMcpMetaContractOptions,
  ParseMcpMetaContractResult,
  ToolScope,
  ToolsListItem,
  ToolsListResponse,
};
