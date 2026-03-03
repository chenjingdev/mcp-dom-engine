import type { McpMetaAttributes, McpMetaContractError, McpToolContract } from "../core/types";

export interface McpMarkupToolCandidate {
  tagName: string;
  occurrence: number;
  attributes: McpMetaAttributes;
  line?: number;
  column?: number;
}

export interface McpToolManifest {
  version: 1;
  generatedAt: string;
  source: string;
  tools: McpToolContract[];
}

export interface ExtractMcpToolManifestOptions {
  source?: string;
  generatedAt?: string;
}

export interface McpToolManifestExtractionError {
  candidate: McpMarkupToolCandidate;
  errors: McpMetaContractError[];
}

export type ExtractMcpToolManifestResult =
  | {
      ok: true;
      manifest: McpToolManifest;
    }
  | {
      ok: false;
      errors: McpToolManifestExtractionError[];
    };
