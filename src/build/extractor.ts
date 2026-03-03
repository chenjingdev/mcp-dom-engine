import { parseFragment } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";

import { parseMcpMetaContract } from "../core/meta-contract";
import type { McpMetaAttributes, McpToolContract } from "../core/types";
import type {
  ExtractMcpToolManifestOptions,
  ExtractMcpToolManifestResult,
  McpMarkupToolCandidate,
  McpToolManifest,
  McpToolManifestExtractionError,
} from "./types";

const MCP_ATTRIBUTE_PREFIX = "data-mcp-";
const REQUIRED_NAME_ATTRIBUTE = "data-mcp-name";
const DEFAULT_SOURCE = "<inline-markup>";

function createManifest(tools: McpToolContract[], options: ExtractMcpToolManifestOptions): McpToolManifest {
  return {
    version: 1,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    source: options.source ?? DEFAULT_SOURCE,
    tools,
  };
}

function toMcpAttributes(element: DefaultTreeAdapterTypes.Element): McpMetaAttributes {
  const attributes: McpMetaAttributes = {};

  for (const attribute of element.attrs) {
    const name = attribute.name.trim().toLowerCase();
    if (!name.startsWith(MCP_ATTRIBUTE_PREFIX)) {
      continue;
    }
    attributes[name] = attribute.value;
  }

  return attributes;
}

function hasMcpAttributes(attributes: McpMetaAttributes): boolean {
  return Object.keys(attributes).length > 0;
}

function getElementLocation(element: DefaultTreeAdapterTypes.Element): { line?: number; column?: number } {
  const location = element.sourceCodeLocation?.startTag;

  return {
    line: location?.startLine,
    column: location?.startCol,
  };
}

function isElementNode(node: DefaultTreeAdapterTypes.Node): node is DefaultTreeAdapterTypes.Element {
  return typeof (node as DefaultTreeAdapterTypes.Element).tagName === "string";
}

function visitNodes(
  nodes: DefaultTreeAdapterTypes.Node[],
  candidates: McpMarkupToolCandidate[],
  occurrence: { value: number },
): void {
  for (const node of nodes) {
    if (!isElementNode(node)) {
      continue;
    }

    const attributes = toMcpAttributes(node);
    if (hasMcpAttributes(attributes)) {
      occurrence.value += 1;
      const location = getElementLocation(node);
      candidates.push({
        tagName: node.tagName.toLowerCase(),
        occurrence: occurrence.value,
        attributes,
        line: location.line,
        column: location.column,
      });
    }

    if (node.childNodes?.length) {
      visitNodes(node.childNodes, candidates, occurrence);
    }
  }
}

export function extractMcpMetaAttributesFromMarkup(markup: string): McpMarkupToolCandidate[] {
  if (typeof markup !== "string" || !markup.trim()) {
    return [];
  }

  const fragment = parseFragment(markup, { sourceCodeLocationInfo: true });
  const candidates: McpMarkupToolCandidate[] = [];

  visitNodes(fragment.childNodes, candidates, { value: 0 });
  return candidates;
}

export function extractMcpToolManifestFromMarkup(
  markup: string,
  options: ExtractMcpToolManifestOptions = {},
): ExtractMcpToolManifestResult {
  const candidates = extractMcpMetaAttributesFromMarkup(markup);
  const tools: McpToolContract[] = [];
  const errors: McpToolManifestExtractionError[] = [];
  const encounteredNames = new Set<string>();

  for (const candidate of candidates) {
    const existingNamesForCandidate = new Set(encounteredNames);
    const candidateName = candidate.attributes[REQUIRED_NAME_ATTRIBUTE];
    if (typeof candidateName === "string" && candidateName.trim()) {
      encounteredNames.add(candidateName.trim());
    }

    const result = parseMcpMetaContract(candidate.attributes, {
      existingNames: existingNamesForCandidate,
    });

    if (!result.ok) {
      errors.push({
        candidate,
        errors: result.errors,
      });
      continue;
    }

    tools.push(result.tool);
  }

  if (errors.length > 0) {
    return {
      ok: false,
      errors,
    };
  }

  return {
    ok: true,
    manifest: createManifest(tools, options),
  };
}

export function serializeMcpToolManifest(manifest: McpToolManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}
