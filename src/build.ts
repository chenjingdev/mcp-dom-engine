export {
  getExtractManifestUsageText,
  parseExtractManifestArguments,
} from "./build/cli";

export type { ExtractManifestCliArguments } from "./build/cli";

export {
  extractMcpMetaAttributesFromMarkup,
  extractMcpToolManifestFromMarkup,
  serializeMcpToolManifest,
} from "./build/extractor";
export { collectHtmlFilesRecursively } from "./build/files";
export { countMcpMetaAttributeTokens, stripMcpMetaAttributesFromMarkup } from "./build/stripper";

export type {
  ExtractMcpToolManifestOptions,
  ExtractMcpToolManifestResult,
  McpMarkupToolCandidate,
  McpToolManifest,
  McpToolManifestExtractionError,
} from "./build/types";
