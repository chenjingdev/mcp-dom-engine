import type { McpJsonSchemaSubset } from "./types";

const JSON_SCHEMA_TYPES = new Set([
  "null",
  "boolean",
  "object",
  "array",
  "number",
  "integer",
  "string",
] as const);

type JsonSchemaType = "null" | "boolean" | "object" | "array" | "number" | "integer" | "string";

type JsonRecord = Record<string, unknown>;

interface JsonSchemaObject {
  type?: unknown;
  required?: unknown;
  properties?: unknown;
  items?: unknown;
  additionalProperties?: unknown;
}

export interface InputSchemaValidationIssue {
  path: string;
  message: string;
}

export interface InputSchemaValidationResult {
  valid: boolean;
  issues: InputSchemaValidationIssue[];
}

interface TypeConstraintNormalizationResult {
  types: JsonSchemaType[] | null;
  valid: boolean;
}

function isSchemaSubset(value: unknown): value is McpJsonSchemaSubset {
  if (typeof value === "boolean") {
    return true;
  }

  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isJsonObject(value: unknown): value is JsonRecord {
  return isRecord(value);
}

function normalizeTypeConstraint(typeValue: unknown): TypeConstraintNormalizationResult {
  if (typeValue === undefined) {
    return { types: null, valid: true };
  }

  if (typeof typeValue === "string") {
    if (JSON_SCHEMA_TYPES.has(typeValue as JsonSchemaType)) {
      return {
        types: [typeValue as JsonSchemaType],
        valid: true,
      };
    }

    return {
      types: [],
      valid: false,
    };
  }

  if (!Array.isArray(typeValue)) {
    return {
      types: [],
      valid: false,
    };
  }

  const normalizedTypes = new Set<JsonSchemaType>();
  let hasInvalidEntry = false;
  for (const entry of typeValue) {
    if (typeof entry !== "string" || !JSON_SCHEMA_TYPES.has(entry as JsonSchemaType)) {
      hasInvalidEntry = true;
      continue;
    }
    normalizedTypes.add(entry as JsonSchemaType);
  }

  return {
    types: [...normalizedTypes],
    valid: !hasInvalidEntry && normalizedTypes.size > 0,
  };
}

function resolveValueType(value: unknown): JsonSchemaType | "unknown" {
  if (value === null) {
    return "null";
  }

  if (Array.isArray(value)) {
    return "array";
  }

  if (typeof value === "number") {
    return Number.isInteger(value) ? "integer" : "number";
  }

  if (typeof value === "boolean") {
    return "boolean";
  }

  if (typeof value === "string") {
    return "string";
  }

  if (typeof value === "object") {
    return "object";
  }

  return "unknown";
}

function matchesType(value: unknown, expectedType: JsonSchemaType): boolean {
  switch (expectedType) {
    case "null":
      return value === null;
    case "boolean":
      return typeof value === "boolean";
    case "object":
      return isJsonObject(value);
    case "array":
      return Array.isArray(value);
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value) && Number.isFinite(value);
    case "string":
      return typeof value === "string";
    default:
      return false;
  }
}

function formatPath(basePath: string, property: string): string {
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(property)) {
    return `${basePath}.${property}`;
  }

  return `${basePath}[${JSON.stringify(property)}]`;
}

function formatArrayPath(basePath: string, index: number): string {
  return `${basePath}[${index}]`;
}

function validateRequiredFields(
  schema: JsonSchemaObject,
  value: unknown,
  path: string,
  issues: InputSchemaValidationIssue[],
): void {
  if (!isJsonObject(value) || !Array.isArray(schema.required)) {
    return;
  }

  for (const requiredEntry of schema.required) {
    if (typeof requiredEntry !== "string") {
      issues.push({
        path,
        message: "Schema required constraint contains an invalid entry.",
      });
      continue;
    }

    if (!Object.prototype.hasOwnProperty.call(value, requiredEntry)) {
      issues.push({
        path: formatPath(path, requiredEntry),
        message: `Required property "${requiredEntry}" is missing.`,
      });
    }
  }
}

function validateObjectProperties(
  schema: JsonSchemaObject,
  value: unknown,
  path: string,
  issues: InputSchemaValidationIssue[],
): void {
  if (!isJsonObject(value) || !isRecord(schema.properties)) {
    return;
  }

  for (const [propertyName, propertySchema] of Object.entries(schema.properties)) {
    if (!Object.prototype.hasOwnProperty.call(value, propertyName)) {
      continue;
    }

    if (!isSchemaSubset(propertySchema)) {
      issues.push({
        path: formatPath(path, propertyName),
        message: "Schema property definition is invalid.",
      });
      continue;
    }

    validateSchema(propertySchema, value[propertyName], formatPath(path, propertyName), issues);
  }
}

function validateAdditionalProperties(
  schema: JsonSchemaObject,
  value: unknown,
  path: string,
  issues: InputSchemaValidationIssue[],
): void {
  if (!isJsonObject(value) || schema.additionalProperties === undefined) {
    return;
  }

  const knownProperties = isRecord(schema.properties) ? new Set(Object.keys(schema.properties)) : new Set<string>();

  for (const [propertyName, propertyValue] of Object.entries(value)) {
    if (knownProperties.has(propertyName)) {
      continue;
    }

    const propertyPath = formatPath(path, propertyName);
    if (schema.additionalProperties === false) {
      issues.push({
        path: propertyPath,
        message: `Property "${propertyName}" is not allowed.`,
      });
      continue;
    }

    if (isSchemaSubset(schema.additionalProperties)) {
      validateSchema(schema.additionalProperties, propertyValue, propertyPath, issues);
      continue;
    }

    if (schema.additionalProperties !== true) {
      issues.push({
        path,
        message: "Schema additionalProperties definition is invalid.",
      });
      return;
    }
  }
}

function validateArrayItems(
  schema: JsonSchemaObject,
  value: unknown,
  path: string,
  issues: InputSchemaValidationIssue[],
): void {
  if (!Array.isArray(value) || schema.items === undefined) {
    return;
  }

  if (Array.isArray(schema.items)) {
    for (const [index, itemSchema] of schema.items.entries()) {
      if (index >= value.length) {
        break;
      }

      if (!isSchemaSubset(itemSchema)) {
        issues.push({
          path: formatArrayPath(path, index),
          message: "Schema array item definition is invalid.",
        });
        continue;
      }

      validateSchema(itemSchema, value[index], formatArrayPath(path, index), issues);
    }

    return;
  }

  if (!isSchemaSubset(schema.items)) {
    issues.push({
      path,
      message: "Schema items definition is invalid.",
    });
    return;
  }

  value.forEach((itemValue, index) => {
    validateSchema(schema.items as McpJsonSchemaSubset, itemValue, formatArrayPath(path, index), issues);
  });
}

function validateSchema(
  schema: McpJsonSchemaSubset,
  value: unknown,
  path: string,
  issues: InputSchemaValidationIssue[],
): void {
  if (typeof schema === "boolean") {
    if (!schema) {
      issues.push({
        path,
        message: "Value is disallowed by schema.",
      });
    }
    return;
  }

  const schemaObject = schema as JsonSchemaObject;
  const expectedTypeResult = normalizeTypeConstraint(schemaObject.type);

  if (!expectedTypeResult.valid) {
    issues.push({
      path,
      message: "Schema type constraint is invalid.",
    });
    return;
  }

  if (expectedTypeResult.types && !expectedTypeResult.types.some((expectedType) => matchesType(value, expectedType))) {
    const actualType = resolveValueType(value);
    issues.push({
      path,
      message: `Expected type ${expectedTypeResult.types.join(" | ")} but received ${actualType}.`,
    });
    return;
  }

  validateRequiredFields(schemaObject, value, path, issues);
  validateObjectProperties(schemaObject, value, path, issues);
  validateAdditionalProperties(schemaObject, value, path, issues);
  validateArrayItems(schemaObject, value, path, issues);
}

export function validateInputSchemaArguments(
  inputSchema: McpJsonSchemaSubset | null | undefined,
  argumentsPayload: unknown,
): InputSchemaValidationResult {
  if (inputSchema === undefined || inputSchema === null) {
    return {
      valid: true,
      issues: [],
    };
  }

  const issues: InputSchemaValidationIssue[] = [];
  validateSchema(inputSchema, argumentsPayload, "$", issues);

  return {
    valid: issues.length === 0,
    issues,
  };
}
