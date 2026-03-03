import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  extractMcpToolManifestFromMarkup,
  parseExtractManifestArguments,
  serializeMcpToolManifest,
} from "../src/build";
import * as runtimeApi from "../src/index";

describe("F-03 build extraction pipeline", () => {
  it("extracts data-mcp-* metadata into a manifest at build time", () => {
    const markup = `
      <section>
        <button
          data-mcp-name="counter.increment"
          data-mcp-description="Increment counter"
          data-mcp-owner="qa-team"
        >Increment</button>
        <form
          data-mcp-name="counter.submit"
          data-mcp-description="Submit counter"
          data-mcp-action="submit"
          data-mcp-input-schema='{"type":"object","properties":{"step":{"type":"number"}}}'
        ></form>
      </section>
    `;

    const result = extractMcpToolManifestFromMarkup(markup, {
      source: "./fixtures/app.html",
      generatedAt: "2026-03-04T00:00:00.000Z",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("Expected extraction result to succeed.");
    }

    expect(result.manifest).toEqual({
      version: 1,
      generatedAt: "2026-03-04T00:00:00.000Z",
      source: "./fixtures/app.html",
      tools: [
        {
          name: "counter.increment",
          description: "Increment counter",
          action: { type: "click" },
          inputSchema: undefined,
          resultSchema: undefined,
          meta: { owner: "qa-team" },
        },
        {
          name: "counter.submit",
          description: "Submit counter",
          action: { type: "submit" },
          inputSchema: {
            type: "object",
            properties: {
              step: { type: "number" },
            },
          },
          resultSchema: undefined,
          meta: {},
        },
      ],
    });

    expect(serializeMcpToolManifest(result.manifest)).toContain('"version": 1');
  });

  it("fails extraction when contract violations exist in markup", () => {
    const markup = `
      <section>
        <button data-mcp-name="counter.increment" data-mcp-description="Increment counter"></button>
        <button data-mcp-name="counter.increment" data-mcp-description="Duplicate tool"></button>
        <button data-mcp-name="counter.invalid"></button>
      </section>
    `;

    const result = extractMcpToolManifestFromMarkup(markup, {
      source: "./fixtures/invalid.html",
      generatedAt: "2026-03-04T00:00:00.000Z",
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected extraction result to fail.");
    }

    const errorCodes = result.errors.flatMap((entry) => entry.errors.map((error) => error.code));
    expect(errorCodes).toContain("DUPLICATE_TOOL_NAME");
    expect(errorCodes).toContain("MISSING_REQUIRED_FIELD");

    const duplicateError = result.errors.find((entry) =>
      entry.errors.some((error) => error.code === "DUPLICATE_TOOL_NAME"),
    );
    expect(duplicateError?.candidate.occurrence).toBe(2);
  });

  it("ignores fake data-mcp tags inside comments and script text", () => {
    const markup = `
      <!-- <button data-mcp-name="ghost" data-mcp-description="Ghost"></button> -->
      <script>
        const template = '<button data-mcp-name="ghost2" data-mcp-description="Ghost2"></button>';
      </script>
      <button data-mcp-name="counter.increment" data-mcp-description="Increment counter"></button>
    `;

    const result = extractMcpToolManifestFromMarkup(markup, {
      source: "./fixtures/comment-script.html",
      generatedAt: "2026-03-04T00:00:00.000Z",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("Expected extraction result to succeed.");
    }

    expect(result.manifest.tools).toHaveLength(1);
    expect(result.manifest.tools[0]?.name).toBe("counter.increment");
  });

  it("supports attribute values containing greater-than characters", () => {
    const markup = `
      <button
        data-mcp-name="counter.increment"
        data-mcp-description="A > B"
      ></button>
    `;

    const result = extractMcpToolManifestFromMarkup(markup, {
      source: "./fixtures/gt-char.html",
      generatedAt: "2026-03-04T00:00:00.000Z",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("Expected extraction result to succeed.");
    }

    expect(result.manifest.tools[0]?.description).toBe("A > B");
  });

  it("reports duplicate names even when first candidate has another validation error", () => {
    const markup = `
      <button data-mcp-name="dup.name"></button>
      <button data-mcp-name="dup.name" data-mcp-description="Second"></button>
    `;

    const result = extractMcpToolManifestFromMarkup(markup, {
      source: "./fixtures/dup-invalid-first.html",
      generatedAt: "2026-03-04T00:00:00.000Z",
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected extraction result to fail.");
    }

    const errorCodes = result.errors.flatMap((entry) => entry.errors.map((error) => error.code));
    expect(errorCodes).toContain("MISSING_REQUIRED_FIELD");
    expect(errorCodes).toContain("DUPLICATE_TOOL_NAME");
  });

  it("rejects missing values for CLI input/output flags", () => {
    expect(() => parseExtractManifestArguments(["--input", "--output", "out.json"])).toThrow(
      "Missing value for --input.",
    );

    expect(() => parseExtractManifestArguments(["--input", "in.html", "--output"])).toThrow(
      "Missing value for --output.",
    );
  });

  it("keeps runtime API free of DOM auto-scan and auto-register entrypoints", () => {
    expect(runtimeApi).not.toHaveProperty("scanDomAndRegisterTools");
    expect(runtimeApi).not.toHaveProperty("scanAndRegisterDomTools");
    expect(runtimeApi).not.toHaveProperty("autoRegisterDomTools");
    expect(runtimeApi).not.toHaveProperty("registerToolsFromDom");
    expect(runtimeApi).not.toHaveProperty("extractMcpToolManifestFromMarkup");

    const packageJson = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as {
      scripts: Record<string, string>;
      exports: Record<string, unknown>;
    };

    expect(packageJson.scripts).toHaveProperty("build:manifest");
    expect(packageJson.scripts["build:manifest"]).toContain("extract-mcp-meta.mjs");
    expect(packageJson.exports).toHaveProperty("./build");
  });
});
