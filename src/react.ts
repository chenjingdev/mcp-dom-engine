import { useMemo } from "react";

import { createCoreEngine } from "./core/engine";
import { parseMcpMetaContract, validateMcpMetaContract } from "./core/meta-contract";
import type {
  CoreEngine,
  CoreOptions,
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
} from "./core/types";

export function useMcpDomEngine(options: CoreOptions = {}): CoreEngine {
  return useMemo(() => createCoreEngine(options), [options.sessionId]);
}

export { createCoreEngine };
export { parseMcpMetaContract, validateMcpMetaContract };
export type {
  CoreEngine,
  CoreOptions,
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
};
