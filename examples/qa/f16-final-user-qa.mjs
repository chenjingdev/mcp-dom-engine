#!/usr/bin/env node

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import { createCoreEngine, createDomClickEquivalenceAction } from "../../dist/index.js";

const DEFAULT_RECORD_PATH = "./tmp/f-16-qa-latest.json";
const PASS_MARKER = "F16_FINAL_USER_QA_PASS";

function getUsageText() {
  return [
    "Usage:",
    "  pnpm node examples/qa/f16-final-user-qa.mjs [--record <path>] [--no-record]",
    "",
    "Options:",
    `  --record <path>   Write QA pass/fail record JSON (default: ${DEFAULT_RECORD_PATH})`,
    "  --no-record       Skip writing a record file",
    "  -h, --help        Show this help message",
  ].join("\n");
}

function parseArguments(argv) {
  const parsed = {
    help: false,
    recordPath: DEFAULT_RECORD_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === "-h" || token === "--help") {
      parsed.help = true;
      continue;
    }

    if (token === "--no-record") {
      parsed.recordPath = null;
      continue;
    }

    if (token === "--record" || token === "-r") {
      const value = argv[index + 1];
      if (!value || value.startsWith("-")) {
        throw new Error("Expected a file path after --record/-r.");
      }
      parsed.recordPath = value;
      index += 1;
      continue;
    }

    if (token.startsWith("--record=")) {
      const [, value] = token.split("=", 2);
      if (!value) {
        throw new Error("Expected a non-empty value for --record.");
      }
      parsed.recordPath = value;
      continue;
    }

    throw new Error(`Unknown argument "${token}".\n\n${getUsageText()}`);
  }

  return parsed;
}

function inferRecordPathFromArgv(argv) {
  let recordPath = DEFAULT_RECORD_PATH;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === "--no-record") {
      recordPath = null;
      continue;
    }

    if (token === "--record" || token === "-r") {
      const value = argv[index + 1];
      if (value && !value.startsWith("-")) {
        recordPath = value;
        index += 1;
      }
      continue;
    }

    if (token.startsWith("--record=")) {
      const [, value] = token.split("=", 2);
      if (value) {
        recordPath = value;
      }
    }
  }

  return recordPath;
}

function fail(message, details) {
  const error = new Error(message);
  error.details = details;
  throw error;
}

function createClickHarness() {
  let count = 0;
  const pathLog = [];
  const target = new EventTarget();

  target.addEventListener("click", () => {
    pathLog.push("dom.click-handler");
    count += 1;
  });

  target.click = () => {
    pathLog.push("dom.target.click");
    target.dispatchEvent(new Event("click"));
  };

  return {
    target,
    pathLog,
    readCount: () => count,
  };
}

function summarizeCallResponse(response) {
  return {
    callId: response.callId,
    name: response.name,
    isError: response.isError,
    transport: response._meta.transport,
    errorCode: response._meta.errorCode,
    durationMs: response._meta.durationMs,
    result: response.isError ? null : response.result,
  };
}

function assertSuccessCall(response, expectedCallId, expectedAfterCount) {
  if (response.isError) {
    fail(`tools/call "${expectedCallId}" returned an error response.`, {
      response,
    });
  }

  if (response.callId !== expectedCallId) {
    fail(`tools/call response callId mismatch for "${expectedCallId}".`, {
      expectedCallId,
      actualCallId: response.callId,
      response,
    });
  }

  if (response._meta.transport !== "direct" && response._meta.transport !== "bridge") {
    fail(`Unsupported transport "${response._meta.transport}" in tools/call response.`, {
      response,
    });
  }

  const result = response.result;
  if (typeof result !== "object" || result === null) {
    fail(`tools/call "${expectedCallId}" returned a non-object result.`, {
      result,
      response,
    });
  }

  const increment = result.increment;
  const afterCount = result.afterCount;
  if (increment !== 1 || afterCount !== expectedAfterCount) {
    fail(`tools/call "${expectedCallId}" failed +1 counter QA assertion.`, {
      expectedIncrement: 1,
      actualIncrement: increment,
      expectedAfterCount,
      actualAfterCount: afterCount,
      response,
    });
  }
}

async function writeRecordFile(recordPath, record) {
  const absolutePath = resolve(process.cwd(), recordPath);
  await mkdir(dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, JSON.stringify(record, null, 2) + "\n", "utf8");
  return absolutePath;
}

function createBaseRecord({ status, startedAt, finishedAt }) {
  return {
    taskId: "F-16",
    status,
    startedAt,
    finishedAt,
    sessionId: null,
    screenId: null,
    scopeVersion: null,
    toolNames: [],
    callSummaries: [],
    finalCount: null,
    pathLog: [],
    passMarker: null,
    error: null,
  };
}

async function runFinalUserQa() {
  const harness = createClickHarness();
  const engine = createCoreEngine({
    sessionId: "qa-f16-session",
    screenId: "counter",
  });

  engine.replaceActiveTools([
    {
      name: "counter.increment",
      description: "Increment counter by exactly one click.",
      action: createDomClickEquivalenceAction({
        resolveTarget: () => harness.target,
        readCount: harness.readCount,
        targetLabel: "qa-counter-button",
      }),
    },
  ]);

  const toolsListResponse = engine.toolsList();
  console.log("[qa:f16] tools/list response");
  console.log(JSON.stringify(toolsListResponse, null, 2));

  const toolNames = toolsListResponse.tools.map((tool) => tool.name);
  if (!toolNames.includes("counter.increment")) {
    fail('Expected "counter.increment" in tools/list response.', {
      toolsListResponse,
    });
  }

  const requestBase = {
    sessionId: engine.sessionId,
    name: "counter.increment",
    arguments: {},
    scopeVersion: toolsListResponse.scopeVersion,
  };

  const firstResponse = await engine.toolsCall({
    ...requestBase,
    callId: "qa-f16-call-1",
  });
  const secondResponse = await engine.toolsCall({
    ...requestBase,
    callId: "qa-f16-call-2",
  });

  console.log("[qa:f16] tools/call responses");
  console.log(
    JSON.stringify(
      [summarizeCallResponse(firstResponse), summarizeCallResponse(secondResponse)],
      null,
      2,
    ),
  );

  assertSuccessCall(firstResponse, "qa-f16-call-1", 1);
  assertSuccessCall(secondResponse, "qa-f16-call-2", 2);

  const finalCount = harness.readCount();
  if (finalCount !== 2) {
    fail("Final counter value mismatch after command-based QA path.", {
      expectedCount: 2,
      actualCount: finalCount,
      responses: [firstResponse, secondResponse],
    });
  }

  const expectedPathLog = [
    "dom.target.click",
    "dom.click-handler",
    "dom.target.click",
    "dom.click-handler",
  ];

  if (JSON.stringify(harness.pathLog) !== JSON.stringify(expectedPathLog)) {
    fail("DOM click handler path log mismatch.", {
      expectedPathLog,
      actualPathLog: harness.pathLog,
    });
  }

  return {
    sessionId: engine.sessionId,
    screenId: engine.screenId,
    scopeVersion: toolsListResponse.scopeVersion,
    toolNames,
    callSummaries: [
      summarizeCallResponse(firstResponse),
      summarizeCallResponse(secondResponse),
    ],
    finalCount,
    pathLog: harness.pathLog,
    passMarker: PASS_MARKER,
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const startedAt = new Date().toISOString();
  let args;

  try {
    args = parseArguments(argv);
    if (args.help) {
      console.log(getUsageText());
      return;
    }

    const qaResult = await runFinalUserQa();
    const finishedAt = new Date().toISOString();
    const record = {
      ...createBaseRecord({
        status: "PASS",
        startedAt,
        finishedAt,
      }),
      ...qaResult,
      error: null,
    };

    if (args.recordPath) {
      const recordPath = await writeRecordFile(args.recordPath, record);
      console.log(`[qa:f16] record written: ${recordPath}`);
    }

    console.log(PASS_MARKER);
  } catch (error) {
    const finishedAt = new Date().toISOString();
    const message = error instanceof Error ? error.message : String(error);
    const details =
      error && typeof error === "object" && "details" in error ? error.details : undefined;
    const recordPath = args ? args.recordPath : inferRecordPathFromArgv(argv);

    const record = {
      ...createBaseRecord({
        status: "FAIL",
        startedAt,
        finishedAt,
      }),
      error: {
        message,
        details: details ?? null,
      },
    };

    if (recordPath) {
      const writtenPath = await writeRecordFile(recordPath, record);
      console.error(`[qa:f16] fail record written: ${writtenPath}`);
    }

    console.error(`[qa:f16] FAILED: ${message}`);
    if (details !== undefined) {
      console.error(JSON.stringify(details, null, 2));
    }
    process.exitCode = 1;
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[qa:f16] ${message}`);
  process.exitCode = 1;
});
