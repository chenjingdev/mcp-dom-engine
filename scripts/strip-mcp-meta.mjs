#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import { countMcpMetaAttributeTokens, stripMcpMetaAttributesFromMarkup } from "../dist/build.js";

function getUsageText() {
  return [
    "Usage:",
    "  node scripts/strip-mcp-meta.mjs --input <markup-file> --output <markup-file>",
    "",
    "Options:",
    "  -i, --input          HTML/markup input file path",
    "  -o, --output         stripped markup output file path",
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
    input: "",
    output: "",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === "-h" || token === "--help") {
      parsed.help = true;
      continue;
    }

    if (token === "-i" || token === "--input") {
      const result = readArgumentValue(token, argv, index);
      parsed.input = result.value;
      index = result.nextIndex;
      continue;
    }

    if (token === "-o" || token === "--output") {
      const result = readArgumentValue(token, argv, index);
      parsed.output = result.value;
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

  if (!args.input || !args.output) {
    throw new Error("Both --input and --output are required.\n\n" + getUsageText());
  }

  const inputPath = resolve(process.cwd(), args.input);
  const outputPath = resolve(process.cwd(), args.output);

  const markup = await readFile(inputPath, "utf8");
  const beforeCount = countMcpMetaAttributeTokens(markup);
  const strippedMarkup = stripMcpMetaAttributesFromMarkup(markup);
  const afterCount = countMcpMetaAttributeTokens(strippedMarkup);

  if (afterCount !== 0) {
    throw new Error(`data-mcp-* tokens remain after strip (${afterCount}).`);
  }

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, strippedMarkup, "utf8");

  console.log(
    `[mcp-dom-engine] Stripped ${beforeCount} data-mcp-* tokens from ${args.input} -> ${args.output}`,
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[mcp-dom-engine] ${message}`);
  process.exitCode = 1;
});
