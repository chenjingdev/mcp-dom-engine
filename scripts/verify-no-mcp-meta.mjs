#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";

import { collectHtmlFilesRecursively, countMcpMetaAttributeTokens } from "../dist/build.js";

function getUsageText() {
  return [
    "Usage:",
    "  node scripts/verify-no-mcp-meta.mjs [--dir <dist-dir>]",
    "",
    "Options:",
    "  -d, --dir            directory containing html build outputs (default: ./dist)",
    "  -h, --help           show help",
  ].join("\n");
}

function readArgumentValue(flag, argv, index) {
  const value = argv[index + 1];
  if (!value || value.startsWith("-")) {
    throw new Error(`Missing value for ${flag}.\n\n${getUsageText()}`);
  }
  return { value, nextIndex: index + 1 };
}

function parseArguments(argv) {
  const parsed = {
    help: false,
    directory: "./dist",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === "-h" || token === "--help") {
      parsed.help = true;
      continue;
    }

    if (token === "-d" || token === "--dir") {
      const result = readArgumentValue(token, argv, index);
      parsed.directory = result.value;
      index = result.nextIndex;
      continue;
    }

    throw new Error(`Unknown argument: ${token}\n\n${getUsageText()}`);
  }

  return parsed;
}

async function main() {
  const args = parseArguments(process.argv.slice(2));
  if (args.help) {
    console.log(getUsageText());
    return;
  }

  const directoryPath = resolve(process.cwd(), args.directory);
  const htmlPaths = await collectHtmlFilesRecursively(directoryPath);

  if (htmlPaths.length === 0) {
    throw new Error(`No .html files found in ${args.directory}.`);
  }

  const violations = [];

  for (const htmlPath of htmlPaths) {
    const content = await readFile(htmlPath, "utf8");
    const tokenCount = countMcpMetaAttributeTokens(content);
    if (tokenCount > 0) {
      violations.push({ path: relative(directoryPath, htmlPath), tokenCount });
    }
  }

  if (violations.length > 0) {
    console.error("[mcp-dom-engine] data-mcp-* tokens were found in production HTML outputs:");
    for (const violation of violations) {
      console.error(`  ${violation.path}: ${violation.tokenCount}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(`[mcp-dom-engine] Verified ${htmlPaths.length} HTML files. data-mcp-* tokens: 0`);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[mcp-dom-engine] ${message}`);
  process.exitCode = 1;
});
