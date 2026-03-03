import { readFileSync } from "node:fs";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import {
  collectHtmlFilesRecursively,
  countMcpMetaAttributeTokens,
  extractMcpToolManifestFromMarkup,
  stripMcpMetaAttributesFromMarkup,
} from "../src/build";

describe("F-04 build strip pipeline", () => {
  it("strips data-mcp-* attributes while keeping non-mcp attributes", () => {
    const markup = `
      <!doctype html>
      <html lang="en">
        <body>
          <button
            data-mcp-name="counter.increment"
            data-mcp-description="Increment counter"
            data-role="counter-button"
          >
            Increment
          </button>
        </body>
      </html>
    `;

    const strippedMarkup = stripMcpMetaAttributesFromMarkup(markup);

    expect(strippedMarkup).not.toContain("data-mcp-name");
    expect(strippedMarkup).not.toContain("data-mcp-description");
    expect(strippedMarkup).toContain('data-role="counter-button"');
    expect(countMcpMetaAttributeTokens(strippedMarkup)).toBe(0);
  });

  it("counts only real HTML attributes and ignores script text tokens", () => {
    const markup = `
      <div DATA-MCP-NAME="counter.increment"></div>
      <script>
        const text = "data-mcp-name";
      </script>
    `;

    expect(countMcpMetaAttributeTokens(markup)).toBe(1);
  });

  it("preserves fragment shape without injecting html wrappers", () => {
    const fragment = `<button data-mcp-name="counter.increment" data-mcp-description="Increment"></button>`;
    const stripped = stripMcpMetaAttributesFromMarkup(fragment);

    expect(stripped.trim().toLowerCase().startsWith("<button")).toBe(true);
    expect(stripped.toLowerCase()).not.toContain("<html");
    expect(stripped).not.toContain("data-mcp-");
  });

  it("keeps extraction capability before strip and removes extractable metadata after strip", () => {
    const markup = `
      <button
        data-mcp-name="counter.increment"
        data-mcp-description="Increment counter"
      ></button>
    `;

    const extractionBeforeStrip = extractMcpToolManifestFromMarkup(markup, {
      source: "./fixtures/f04-before-strip.html",
      generatedAt: "2026-03-04T00:00:00.000Z",
    });

    expect(extractionBeforeStrip.ok).toBe(true);
    if (!extractionBeforeStrip.ok) {
      throw new Error("Expected extraction before strip to succeed.");
    }
    expect(extractionBeforeStrip.manifest.tools).toHaveLength(1);

    const strippedMarkup = stripMcpMetaAttributesFromMarkup(markup);
    const extractionAfterStrip = extractMcpToolManifestFromMarkup(strippedMarkup, {
      source: "./fixtures/f04-after-strip.html",
      generatedAt: "2026-03-04T00:00:00.000Z",
    });

    expect(extractionAfterStrip.ok).toBe(true);
    if (!extractionAfterStrip.ok) {
      throw new Error("Expected extraction after strip to succeed.");
    }
    expect(extractionAfterStrip.manifest.tools).toHaveLength(0);
    expect(countMcpMetaAttributeTokens(strippedMarkup)).toBe(0);
  });

  it("defines production build pipeline order as extract -> strip -> verify", () => {
    const packageJson = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as {
      scripts: Record<string, string>;
    };

    const productionScript = packageJson.scripts["build:production"];
    expect(productionScript).toBeTruthy();
    expect(productionScript).toContain("build:manifest");
    expect(productionScript).toContain("build:strip");
    expect(productionScript).toContain("verify:dist:no-mcp-meta");

    const extractIndex = productionScript.indexOf("build:manifest");
    const stripIndex = productionScript.indexOf("build:strip");
    const verifyIndex = productionScript.indexOf("verify:dist:no-mcp-meta");

    expect(extractIndex).toBeGreaterThanOrEqual(0);
    expect(stripIndex).toBeGreaterThan(extractIndex);
    expect(verifyIndex).toBeGreaterThan(stripIndex);
  });

  it("collects html files recursively for production verification", async () => {
    const root = await mkdtemp(join(tmpdir(), "mcp-dom-engine-f04-"));
    const nestedDir = join(root, "nested");
    await mkdir(nestedDir, { recursive: true });

    await writeFile(join(root, "index.html"), "<html></html>", "utf8");
    await writeFile(join(nestedDir, "page.html"), "<html></html>", "utf8");
    await writeFile(join(nestedDir, "note.txt"), "ignore", "utf8");

    const htmlFiles = await collectHtmlFilesRecursively(root);
    expect(htmlFiles.map((path) => relative(root, path))).toEqual(["index.html", "nested/page.html"]);
  });
});
