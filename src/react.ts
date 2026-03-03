import { useMemo } from "react";

import { createCoreEngine } from "./core/engine";
import { createDomClickEquivalenceAction } from "./core/click-equivalence-action";
import { createScopedToolRegistry } from "./core/tool-registry";
import { parseMcpMetaContract, validateMcpMetaContract } from "./core/meta-contract";
import type {
  BridgeToolsCallContext,
  BridgeToolsListContext,
  CoreBridgeTransport,
  CoreDirectTransportGuard,
  CoreDirectTransportGuardContext,
  CoreEngine,
  CoreListedTool,
  CoreOptions,
  CoreTransportOperation,
  DomClickActionTarget,
  DomClickEquivalenceActionFactoryOptions,
  DomClickEquivalenceActionResult,
  CoreToolActionDefinition,
  CoreToolActionExecutionContext,
  MaybePromise,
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
  ToolsCallRequest,
  ToolsCallResponse,
  ToolsCallTransport,
  ToolsListItem,
  ToolsListResponse,
} from "./core/types";

export function useMcpDomEngine(options: CoreOptions = {}): CoreEngine {
  return useMemo(
    () => createCoreEngine(options),
    [
      options.sessionId,
      options.screenId,
      options.registry,
      options.toolsCallPolicy,
      options.bridgeTransport,
      options.directTransportGuard,
    ],
  );
}

export { createCoreEngine };
export { createDomClickEquivalenceAction };
export { createScopedToolRegistry };
export { parseMcpMetaContract, validateMcpMetaContract };
export type {
  BridgeToolsCallContext,
  BridgeToolsListContext,
  CoreBridgeTransport,
  CoreDirectTransportGuard,
  CoreDirectTransportGuardContext,
  CoreEngine,
  CoreListedTool,
  CoreOptions,
  CoreTransportOperation,
  DomClickActionTarget,
  DomClickEquivalenceActionFactoryOptions,
  DomClickEquivalenceActionResult,
  CoreToolActionDefinition,
  CoreToolActionExecutionContext,
  MaybePromise,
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
  ToolsCallRequest,
  ToolsCallResponse,
  ToolsCallTransport,
  ToolsListItem,
  ToolsListResponse,
};
