#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import {
  extractMcpToolManifestFromMarkup,
  getExtractManifestUsageText,
  parseExtractManifestArguments,
  serializeMcpToolManifest,
} from "../dist/build.js";

function printExtractionErrors(extractionErrors) {
  console.error("[mcp-dom-engine] Contract violations detected:");

  for (const extractionError of extractionErrors) {
    const { candidate, errors } = extractionError;
    const location = candidate.line && candidate.column ? ` @${candidate.line}:${candidate.column}` : "";
    console.error(`  <${candidate.tagName}> #${candidate.occurrence}${location}`);

    for (const error of errors) {
      console.error(`    [${error.code}] ${error.attribute}: ${error.message}`);
    }
  }
}

async function main() {
  const args = parseExtractManifestArguments(process.argv.slice(2));
  if (args.help) {
    console.log(getExtractManifestUsageText());
    return;
  }

  if (!args.input || !args.output) {
    throw new Error("Both --input and --output are required.\n\n" + getExtractManifestUsageText());
  }

  const inputPath = resolve(process.cwd(), args.input);
  const outputPath = resolve(process.cwd(), args.output);

  const markup = await readFile(inputPath, "utf8");
  const result = extractMcpToolManifestFromMarkup(markup, {
    source: args.input,
    generatedAt: args.generatedAt,
  });

  if (!result.ok) {
    printExtractionErrors(result.errors);
    process.exitCode = 1;
    return;
  }

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, serializeMcpToolManifest(result.manifest), "utf8");

  console.log(
    `[mcp-dom-engine] Extracted ${result.manifest.tools.length} tools from ${args.input} -> ${args.output}`,
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[mcp-dom-engine] ${message}`);
  process.exitCode = 1;
});
