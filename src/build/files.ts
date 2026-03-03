import { readdir } from "node:fs/promises";
import { join } from "node:path";

async function walkHtmlFiles(directoryPath: string, output: string[]): Promise<void> {
  const entries = await readdir(directoryPath, { withFileTypes: true });

  for (const entry of entries) {
    const entryPath = join(directoryPath, entry.name);
    if (entry.isDirectory()) {
      await walkHtmlFiles(entryPath, output);
      continue;
    }

    if (entry.isFile() && entry.name.toLowerCase().endsWith(".html")) {
      output.push(entryPath);
    }
  }
}

export async function collectHtmlFilesRecursively(directoryPath: string): Promise<string[]> {
  const htmlFiles: string[] = [];
  await walkHtmlFiles(directoryPath, htmlFiles);
  htmlFiles.sort();
  return htmlFiles;
}
