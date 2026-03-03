import { parse, parseFragment, serialize } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";

const MCP_ATTRIBUTE_PREFIX = "data-mcp-";
const DOCUMENT_PATTERN = /<!doctype|<html[\s>]/i;

function isElementNode(node: DefaultTreeAdapterTypes.Node): node is DefaultTreeAdapterTypes.Element {
  return typeof (node as DefaultTreeAdapterTypes.Element).tagName === "string";
}

function shouldParseAsDocument(markup: string): boolean {
  return DOCUMENT_PATTERN.test(markup);
}

function visitNodes(
  nodes: DefaultTreeAdapterTypes.Node[],
  visitor: (element: DefaultTreeAdapterTypes.Element) => void,
): void {
  for (const node of nodes) {
    if (!isElementNode(node)) {
      continue;
    }

    visitor(node);

    if (node.childNodes.length > 0) {
      visitNodes(node.childNodes, visitor);
    }
  }
}

function isMcpMetaAttribute(attributeName: string): boolean {
  return attributeName.trim().toLowerCase().startsWith(MCP_ATTRIBUTE_PREFIX);
}

function stripMcpAttributesInNodes(nodes: DefaultTreeAdapterTypes.Node[]): void {
  visitNodes(nodes, (element) => {
    if (element.attrs.length === 0) {
      return;
    }

    element.attrs = element.attrs.filter((attribute) => !isMcpMetaAttribute(attribute.name));
  });
}

export function stripMcpMetaAttributesFromMarkup(markup: string): string {
  if (typeof markup !== "string" || markup.length === 0) {
    return "";
  }

  if (!markup.trim()) {
    return markup;
  }

  if (shouldParseAsDocument(markup)) {
    const document = parse(markup);
    stripMcpAttributesInNodes(document.childNodes);
    return serialize(document);
  }

  const fragment = parseFragment(markup);
  stripMcpAttributesInNodes(fragment.childNodes);
  return serialize(fragment);
}

export function countMcpMetaAttributeTokens(markup: string): number {
  if (typeof markup !== "string" || markup.length === 0 || !markup.trim()) {
    return 0;
  }

  const documentOrFragment = shouldParseAsDocument(markup) ? parse(markup) : parseFragment(markup);
  let count = 0;

  visitNodes(documentOrFragment.childNodes, (element) => {
    for (const attribute of element.attrs) {
      if (isMcpMetaAttribute(attribute.name)) {
        count += 1;
      }
    }
  });

  return count;
}
