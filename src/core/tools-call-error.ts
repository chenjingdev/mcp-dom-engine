import type { InputSchemaValidationIssue } from "./input-schema-validator";

export interface InvalidToolCallArgumentErrorOptions {
  callId: string;
  toolName: string;
  issues: InputSchemaValidationIssue[];
}

function summarizeIssues(issues: InputSchemaValidationIssue[]): string {
  if (issues.length === 0) {
    return "No validation details available.";
  }

  return issues
    .map((issue) => `${issue.path}: ${issue.message}`)
    .join("; ");
}

export class InvalidToolCallArgumentError extends Error {
  readonly code = "INVALID_ARGUMENT" as const;
  readonly callId: string;
  readonly toolName: string;
  readonly issues: InputSchemaValidationIssue[];

  constructor(options: InvalidToolCallArgumentErrorOptions) {
    super(
      `tools/call INVALID_ARGUMENT for callId "${options.callId}" and tool "${options.toolName}": ${summarizeIssues(options.issues)}`,
    );

    this.name = "InvalidToolCallArgumentError";
    this.callId = options.callId;
    this.toolName = options.toolName;
    this.issues = options.issues.map((issue) => ({ ...issue }));
  }
}
