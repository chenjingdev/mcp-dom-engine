import { describe, expect, it } from "vitest";

import { parseMcpMetaContract, validateMcpMetaContract } from "../src/index";

describe("F-02 declarative meta contract", () => {
  it("maps required fields and optional schemas to tool contract", () => {
    const result = parseMcpMetaContract({
      "data-mcp-name": "counter.increment",
      "data-mcp-description": "Increment counter by clicking the button",
      "data-mcp-action": "submit",
      "data-mcp-input-schema": '{"type":"object","properties":{"step":{"type":"number"}}}',
      "data-mcp-result-schema": '{"type":"object","properties":{"count":{"type":"number"}}}',
      "data-mcp-owner": "qa-team",
      "data-mcp-transport": "direct",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("Expected parse result to succeed.");
    }

    expect(result.tool).toEqual({
      name: "counter.increment",
      description: "Increment counter by clicking the button",
      action: { type: "submit" },
      inputSchema: {
        type: "object",
        properties: {
          step: { type: "number" },
        },
      },
      resultSchema: {
        type: "object",
        properties: {
          count: { type: "number" },
        },
      },
      meta: {
        owner: "qa-team",
        transport: "direct",
      },
    });
  });

  it("defaults action type to click when data-mcp-action is absent", () => {
    const result = parseMcpMetaContract({
      "data-mcp-name": "counter.increment",
      "data-mcp-description": "Increment counter",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("Expected parse result to succeed.");
    }

    expect(result.tool.action).toEqual({ type: "click" });
  });

  it("returns explicit errors when required fields are missing", () => {
    const result = parseMcpMetaContract({
      "data-mcp-action": "click",
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected parse result to fail.");
    }

    expect(result.errors).toEqual([
      {
        code: "MISSING_REQUIRED_FIELD",
        attribute: "data-mcp-name",
        message: 'Missing required attribute "data-mcp-name".',
      },
      {
        code: "MISSING_REQUIRED_FIELD",
        attribute: "data-mcp-description",
        message: 'Missing required attribute "data-mcp-description".',
      },
    ]);
  });

  it("returns an explicit error when schema JSON parsing fails", () => {
    const result = parseMcpMetaContract({
      "data-mcp-name": "counter.increment",
      "data-mcp-description": "Increment counter",
      "data-mcp-input-schema": "{invalid json",
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected parse result to fail.");
    }

    expect(result.errors).toContainEqual({
      code: "INVALID_JSON",
      attribute: "data-mcp-input-schema",
      message: 'Attribute "data-mcp-input-schema" must be valid JSON.',
    });
  });

  it("returns an explicit error when result schema JSON parsing fails", () => {
    const result = parseMcpMetaContract({
      "data-mcp-name": "counter.increment",
      "data-mcp-description": "Increment counter",
      "data-mcp-result-schema": "{invalid json",
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected parse result to fail.");
    }

    expect(result.errors).toContainEqual({
      code: "INVALID_JSON",
      attribute: "data-mcp-result-schema",
      message: 'Attribute "data-mcp-result-schema" must be valid JSON.',
    });
  });

  it("accepts JSON boolean schemas and rejects non-schema JSON values", () => {
    const validBoolean = parseMcpMetaContract({
      "data-mcp-name": "counter.increment",
      "data-mcp-description": "Increment counter",
      "data-mcp-input-schema": "true",
      "data-mcp-result-schema": "false",
    });

    expect(validBoolean.ok).toBe(true);

    const invalidScalar = parseMcpMetaContract({
      "data-mcp-name": "counter.increment",
      "data-mcp-description": "Increment counter",
      "data-mcp-input-schema": "123",
      "data-mcp-result-schema": "[]",
    });

    expect(invalidScalar.ok).toBe(false);
    if (invalidScalar.ok) {
      throw new Error("Expected parse result to fail.");
    }

    expect(invalidScalar.errors).toContainEqual({
      code: "INVALID_SCHEMA",
      attribute: "data-mcp-input-schema",
      message: 'Attribute "data-mcp-input-schema" must be a JSON object or boolean schema.',
    });
    expect(invalidScalar.errors).toContainEqual({
      code: "INVALID_SCHEMA",
      attribute: "data-mcp-result-schema",
      message: 'Attribute "data-mcp-result-schema" must be a JSON object or boolean schema.',
    });
  });

  it("rejects extension keys that collide with reserved keys", () => {
    const result = parseMcpMetaContract({
      "data-mcp-name": "counter.increment",
      "data-mcp-description": "Increment counter",
      "data-mcp-input_schema": "forbidden",
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected parse result to fail.");
    }

    expect(result.errors).toContainEqual({
      code: "RESERVED_META_KEY",
      attribute: "data-mcp-input_schema",
      message: 'Meta key "input_schema" is reserved and cannot be overridden.',
    });

    const aliasCollision = parseMcpMetaContract({
      "data-mcp-name": "counter.increment",
      "data-mcp-description": "Increment counter",
      "data-mcp-RESULT.schema": "forbidden",
    });

    expect(aliasCollision.ok).toBe(false);
    if (aliasCollision.ok) {
      throw new Error("Expected parse result to fail.");
    }

    expect(aliasCollision.errors).toContainEqual({
      code: "RESERVED_META_KEY",
      attribute: "data-mcp-result.schema",
      message: 'Meta key "result.schema" is reserved and cannot be overridden.',
    });
  });

  it("rejects blank required values even when keys are present", () => {
    const result = parseMcpMetaContract({
      "data-mcp-name": "   ",
      "data-mcp-description": "",
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected parse result to fail.");
    }

    expect(result.errors).toEqual([
      {
        code: "MISSING_REQUIRED_FIELD",
        attribute: "data-mcp-name",
        message: 'Missing required attribute "data-mcp-name".',
      },
      {
        code: "MISSING_REQUIRED_FIELD",
        attribute: "data-mcp-description",
        message: 'Missing required attribute "data-mcp-description".',
      },
    ]);
  });

  it("rejects duplicate names when existing session names are provided", () => {
    const result = parseMcpMetaContract(
      {
        "data-mcp-name": "counter.increment",
        "data-mcp-description": "Increment counter",
      },
      { existingNames: ["counter.increment"] },
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected parse result to fail.");
    }

    expect(result.errors).toContainEqual({
      code: "DUPLICATE_TOOL_NAME",
      attribute: "data-mcp-name",
      message: 'Tool name "counter.increment" must be unique within the session.',
    });
  });

  it("validator reports missing required name and description", () => {
    const validation = validateMcpMetaContract({
      action: { type: "click" },
      meta: {},
    });

    expect(validation.valid).toBe(false);
    expect(validation.errors).toEqual([
      {
        code: "MISSING_REQUIRED_FIELD",
        attribute: "data-mcp-name",
        message: 'Missing required attribute "data-mcp-name".',
      },
      {
        code: "MISSING_REQUIRED_FIELD",
        attribute: "data-mcp-description",
        message: 'Missing required attribute "data-mcp-description".',
      },
    ]);
  });
});
