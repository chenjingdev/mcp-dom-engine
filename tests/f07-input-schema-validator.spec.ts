import { describe, expect, it } from "vitest";

import { validateInputSchemaArguments } from "../src/core/input-schema-validator";

describe("F-07 input schema validator", () => {
  it("accepts payload that satisfies required fields and property types", () => {
    const result = validateInputSchemaArguments(
      {
        type: "object",
        required: ["value"],
        properties: {
          value: { type: "number" },
        },
      },
      {
        value: 10,
      },
    );

    expect(result).toEqual({
      valid: true,
      issues: [],
    });
  });

  it("reports missing required field", () => {
    const result = validateInputSchemaArguments(
      {
        type: "object",
        required: ["value"],
        properties: {
          value: { type: "number" },
        },
      },
      {},
    );

    expect(result.valid).toBe(false);
    expect(result.issues).toContainEqual({
      path: "$.value",
      message: 'Required property "value" is missing.',
    });
  });

  it("reports property type mismatch", () => {
    const result = validateInputSchemaArguments(
      {
        type: "object",
        properties: {
          value: { type: "number" },
        },
      },
      {
        value: "ten",
      },
    );

    expect(result.valid).toBe(false);
    expect(result.issues).toContainEqual({
      path: "$.value",
      message: "Expected type number but received string.",
    });
  });

  it("supports boolean schemas", () => {
    expect(validateInputSchemaArguments(true, { any: "value" })).toEqual({
      valid: true,
      issues: [],
    });

    const falseSchemaResult = validateInputSchemaArguments(false, { any: "value" });
    expect(falseSchemaResult.valid).toBe(false);
    expect(falseSchemaResult.issues).toContainEqual({
      path: "$",
      message: "Value is disallowed by schema.",
    });
  });

  it("fails closed for invalid nested property schema definitions", () => {
    const result = validateInputSchemaArguments(
      {
        type: "object",
        properties: {
          value: "number" as unknown as Record<string, unknown>,
        },
      },
      {
        value: "bad",
      },
    );

    expect(result.valid).toBe(false);
    expect(result.issues).toContainEqual({
      path: "$.value",
      message: "Schema property definition is invalid.",
    });
  });

  it("fails closed for invalid type arrays", () => {
    const result = validateInputSchemaArguments(
      {
        type: ["number", "numbr"] as unknown as string[],
      },
      10,
    );

    expect(result.valid).toBe(false);
    expect(result.issues).toContainEqual({
      path: "$",
      message: "Schema type constraint is invalid.",
    });
  });
});
