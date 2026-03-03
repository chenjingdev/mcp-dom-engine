export interface ExtractManifestCliArguments {
  help: boolean;
  input: string;
  output: string;
  generatedAt?: string;
}

export function getExtractManifestUsageText(): string {
  return [
    "Usage:",
    "  node scripts/extract-mcp-meta.mjs --input <markup-file> --output <manifest-file> [--generated-at <iso8601>]",
    "",
    "Options:",
    "  -i, --input          HTML/markup input file path",
    "  -o, --output         output manifest JSON path",
    "  -g, --generated-at   generatedAt timestamp override",
    "  -h, --help           show help",
  ].join("\n");
}

function readArgumentValue(flag: string, argv: string[], index: number): { value: string; nextIndex: number } {
  const value = argv[index + 1];
  if (!value || value.startsWith("-")) {
    throw new Error(`Missing value for ${flag}.\n\n${getExtractManifestUsageText()}`);
  }
  return { value, nextIndex: index + 1 };
}

export function parseExtractManifestArguments(argv: string[]): ExtractManifestCliArguments {
  const parsed: ExtractManifestCliArguments = {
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

    if (token === "-g" || token === "--generated-at") {
      const result = readArgumentValue(token, argv, index);
      parsed.generatedAt = result.value;
      index = result.nextIndex;
      continue;
    }

    throw new Error(`Unknown argument: ${token}\n\n${getExtractManifestUsageText()}`);
  }

  return parsed;
}
