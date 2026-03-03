import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { createCoreEngine } from "../src/index";

describe("F-01 package structure", () => {
  it("normalizes and registers core tools", () => {
    const engine = createCoreEngine({ sessionId: "s1" });
    engine.registerTool("  button.click  ");

    expect(engine.listTools()).toEqual(["button.click"]);
  });

  it("rejects empty tool names", () => {
    const engine = createCoreEngine();

    expect(() => engine.registerTool("")).toThrow("non-empty");
    expect(() => engine.registerTool("   ")).toThrow("non-empty");
  });

  it("declares split entrypoints for core and react", () => {
    const pkgPath = join(process.cwd(), "package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
      exports: Record<string, unknown>;
    };

    expect(pkg.exports).toHaveProperty(".");
    expect(pkg.exports).toHaveProperty("./react");
  });

  it("keeps react imports out of core sources", () => {
    const coreIndex = readFileSync(join(process.cwd(), "src/index.ts"), "utf8");
    const coreEngine = readFileSync(join(process.cwd(), "src/core/engine.ts"), "utf8");
    const coreTypes = readFileSync(join(process.cwd(), "src/core/types.ts"), "utf8");

    expect(coreIndex).not.toMatch(/from ["']react["']/);
    expect(coreEngine).not.toMatch(/from ["']react["']/);
    expect(coreTypes).not.toMatch(/from ["']react["']/);
  });
});
