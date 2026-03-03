import { createCoreEngine } from "../../dist/index.js";

function fail(message, details) {
  console.error(`[quickstart] FAILED: ${message}`);
  if (details !== undefined) {
    console.error(JSON.stringify(details, null, 2));
  }
  process.exitCode = 1;
}

async function main() {
  const engine = createCoreEngine({
    sessionId: "quickstart-session",
    screenId: "home",
  });

  let count = 0;

  engine.replaceActiveTools([
    {
      name: "counter.increment",
      description: "Increment counter by exactly one.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["step"],
        properties: {
          step: {
            type: "number",
            const: 1,
          },
        },
      },
      action: {
        type: "click",
        execute: ({ arguments: args }) => {
          const step = typeof args === "object" && args !== null ? args.step : undefined;

          if (step !== 1) {
            throw new Error("step must be exactly 1");
          }

          count += 1;
          return {
            increment: step,
            count,
          };
        },
      },
    },
  ]);

  const toolsListResponse = engine.toolsList();
  console.log("[quickstart] tools/list response");
  console.log(JSON.stringify(toolsListResponse, null, 2));

  const toolsCallResponse = await engine.toolsCall({
    sessionId: engine.sessionId,
    callId: "quickstart-call-1",
    name: "counter.increment",
    arguments: {
      step: 1,
    },
    scopeVersion: toolsListResponse.scopeVersion,
  });

  console.log("[quickstart] tools/call response");
  console.log(JSON.stringify(toolsCallResponse, null, 2));

  if (toolsCallResponse.isError) {
    fail("tools/call returned an error response", toolsCallResponse.error);
    return;
  }

  if (!toolsCallResponse._meta || toolsCallResponse._meta.transport !== "direct") {
    fail('expected direct transport on first success path', toolsCallResponse._meta);
    return;
  }

  const result = toolsCallResponse.result;
  if (
    typeof result !== "object" ||
    result === null ||
    result.increment !== 1 ||
    result.count !== 1
  ) {
    fail("unexpected action result payload", result);
    return;
  }

  console.log("FIRST_TOOLS_CALL_SUCCESS");
}

try {
  await main();
} catch (error) {
  fail("unexpected runtime error", {
    message: error instanceof Error ? error.message : String(error),
  });
}
