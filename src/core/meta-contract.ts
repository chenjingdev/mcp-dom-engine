import type {
  McpJsonSchemaSubset,
  McpMetaAttributes,
  McpMetaContractError,
  McpMetaContractValidationContext,
  McpMetaContractValidationResult,
  McpToolContract,
  ParseMcpMetaContractOptions,
  ParseMcpMetaContractResult,
} from "./types";

const MCP_ATTRIBUTE_PREFIX = "data-mcp-";
const REQUIRED_NAME_ATTRIBUTE = "data-mcp-name";
const REQUIRED_DESCRIPTION_ATTRIBUTE = "data-mcp-description";
const ACTION_ATTRIBUTE = "data-mcp-action";
const INPUT_SCHEMA_ATTRIBUTE = "data-mcp-input-schema";
const RESULT_SCHEMA_ATTRIBUTE = "data-mcp-result-schema";

const RESERVED_ATTRIBUTES = new Set<string>([
  REQUIRED_NAME_ATTRIBUTE,
  REQUIRED_DESCRIPTION_ATTRIBUTE,
  ACTION_ATTRIBUTE,
  INPUT_SCHEMA_ATTRIBUTE,
  RESULT_SCHEMA_ATTRIBUTE,
]);

const RESERVED_META_KEYS = new Set<string>([
  "name",
  "description",
  "action",
  "inputschema",
  "resultschema",
]);

function normalizeAttributeName(attribute: string): string {
  return attribute.trim().toLowerCase();
}

function normalizeMetaKey(metaKey: string): string {
  return metaKey.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeAttributes(attributes: McpMetaAttributes): Map<string, string> {
  const normalized = new Map<string, string>();

  for (const [attribute, value] of Object.entries(attributes)) {
    if (typeof value !== "string") {
      continue;
    }
    normalized.set(normalizeAttributeName(attribute), value);
  }

  return normalized;
}

function toMissingFieldError(attribute: string): McpMetaContractError {
  return {
    code: "MISSING_REQUIRED_FIELD",
    attribute,
    message: `Missing required attribute "${attribute}".`,
  };
}

function toInvalidJsonError(attribute: string): McpMetaContractError {
  return {
    code: "INVALID_JSON",
    attribute,
    message: `Attribute "${attribute}" must be valid JSON.`,
  };
}

function toInvalidSchemaError(attribute: string): McpMetaContractError {
  return {
    code: "INVALID_SCHEMA",
    attribute,
    message: `Attribute "${attribute}" must be a JSON object or boolean schema.`,
  };
}

function toReservedMetaKeyError(attribute: string, metaKey: string): McpMetaContractError {
  return {
    code: "RESERVED_META_KEY",
    attribute,
    message: `Meta key "${metaKey}" is reserved and cannot be overridden.`,
  };
}

function toDuplicateToolNameError(name: string): McpMetaContractError {
  return {
    code: "DUPLICATE_TOOL_NAME",
    attribute: REQUIRED_NAME_ATTRIBUTE,
    message: `Tool name "${name}" must be unique within the session.`,
  };
}

function isJsonSchemaSubset(value: unknown): value is McpJsonSchemaSubset {
  if (typeof value === "boolean") {
    return true;
  }

  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJsonAttribute(
  normalizedAttributes: Map<string, string>,
  attribute: string,
  errors: McpMetaContractError[],
): McpJsonSchemaSubset | undefined {
  if (!normalizedAttributes.has(attribute)) {
    return undefined;
  }

  const rawValue = normalizedAttributes.get(attribute) ?? "";
  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(rawValue);
  } catch {
    errors.push(toInvalidJsonError(attribute));
    return undefined;
  }

  if (!isJsonSchemaSubset(parsedValue)) {
    errors.push(toInvalidSchemaError(attribute));
    return undefined;
  }

  return parsedValue;
}

export function validateMcpMetaContract(
  tool: Partial<McpToolContract>,
  context: McpMetaContractValidationContext = {},
): McpMetaContractValidationResult {
  const errors: McpMetaContractError[] = [];
  const normalizedName = typeof tool.name === "string" ? tool.name.trim() : "";

  if (!normalizedName) {
    errors.push(toMissingFieldError(REQUIRED_NAME_ATTRIBUTE));
  } else if (context.existingNames) {
    const hasDuplicateName = new Set(context.existingNames).has(normalizedName);
    if (hasDuplicateName) {
      errors.push(toDuplicateToolNameError(normalizedName));
    }
  }

  if (typeof tool.description !== "string" || !tool.description.trim()) {
    errors.push(toMissingFieldError(REQUIRED_DESCRIPTION_ATTRIBUTE));
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function parseMcpMetaContract(
  attributes: McpMetaAttributes,
  options: ParseMcpMetaContractOptions = {},
): ParseMcpMetaContractResult {
  const normalizedAttributes = normalizeAttributes(attributes);
  const errors: McpMetaContractError[] = [];

  const nameValue = normalizedAttributes.get(REQUIRED_NAME_ATTRIBUTE);
  const descriptionValue = normalizedAttributes.get(REQUIRED_DESCRIPTION_ATTRIBUTE);
  const actionValue = normalizedAttributes.get(ACTION_ATTRIBUTE);

  const tool: Partial<McpToolContract> = {
    name: nameValue?.trim(),
    description: descriptionValue?.trim(),
    action: { type: actionValue?.trim() || "click" },
    meta: {},
  };

  const inputSchema = parseJsonAttribute(normalizedAttributes, INPUT_SCHEMA_ATTRIBUTE, errors);
  if (normalizedAttributes.has(INPUT_SCHEMA_ATTRIBUTE) && inputSchema !== undefined) {
    tool.inputSchema = inputSchema;
  }

  const resultSchema = parseJsonAttribute(normalizedAttributes, RESULT_SCHEMA_ATTRIBUTE, errors);
  if (normalizedAttributes.has(RESULT_SCHEMA_ATTRIBUTE) && resultSchema !== undefined) {
    tool.resultSchema = resultSchema;
  }

  for (const [attribute, value] of normalizedAttributes.entries()) {
    if (!attribute.startsWith(MCP_ATTRIBUTE_PREFIX) || RESERVED_ATTRIBUTES.has(attribute)) {
      continue;
    }

    const metaKey = attribute.slice(MCP_ATTRIBUTE_PREFIX.length).trim();
    if (!metaKey) {
      continue;
    }

    if (RESERVED_META_KEYS.has(normalizeMetaKey(metaKey))) {
      errors.push(toReservedMetaKeyError(attribute, metaKey));
      continue;
    }

    const meta = tool.meta as Record<string, string>;
    meta[metaKey] = value;
  }

  const validationResult = validateMcpMetaContract(tool, options);
  if (!validationResult.valid) {
    errors.push(...validationResult.errors);
  }

  if (errors.length > 0) {
    return {
      ok: false,
      errors,
    };
  }

  return {
    ok: true,
    tool: {
      name: tool.name as string,
      description: tool.description as string,
      action: tool.action as { type: string },
      inputSchema: tool.inputSchema,
      resultSchema: tool.resultSchema,
      meta: tool.meta ?? {},
    },
  };
}
