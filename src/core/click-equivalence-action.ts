import type {
  CoreToolActionDefinition,
  DomClickActionTarget,
  DomClickEquivalenceActionFactoryOptions,
  DomClickEquivalenceActionResult,
  MaybePromise,
} from "./types";

const DEFAULT_TARGET_LABEL = "target";

function normalizeTargetLabel(targetLabel: string | undefined): string {
  if (targetLabel === undefined) {
    return DEFAULT_TARGET_LABEL;
  }

  if (typeof targetLabel !== "string") {
    throw new Error("DOM click target label must be a string when provided.");
  }

  const normalized = targetLabel.trim();
  if (!normalized) {
    throw new Error("DOM click target label must be a non-empty string when provided.");
  }

  return normalized;
}

async function readCount(read: () => MaybePromise<number>, phase: "before" | "after"): Promise<number> {
  const value = await read();
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`DOM click equivalence ${phase} count must be a finite number.`);
  }

  if (!Number.isSafeInteger(value)) {
    throw new Error(`DOM click equivalence ${phase} count must be a safe integer.`);
  }

  return value;
}

function resolveTarget(resolve: () => DomClickActionTarget | null | undefined, targetLabel: string): DomClickActionTarget {
  const target = resolve();
  if (!target || typeof target.click !== "function") {
    throw new Error(`DOM click target "${targetLabel}" is not actionable.`);
  }

  return target;
}

function normalizeOptions(
  options: DomClickEquivalenceActionFactoryOptions,
): Required<Pick<DomClickEquivalenceActionFactoryOptions, "resolveTarget" | "readCount">> &
  Pick<DomClickEquivalenceActionFactoryOptions, "waitForCountUpdate"> & {
  targetLabel: string;
} {
  if (!options || typeof options !== "object") {
    throw new Error("DOM click equivalence action options must be an object.");
  }

  if (typeof options.resolveTarget !== "function") {
    throw new Error("DOM click equivalence action options.resolveTarget must be a function.");
  }

  if (typeof options.readCount !== "function") {
    throw new Error("DOM click equivalence action options.readCount must be a function.");
  }

  if (options.waitForCountUpdate !== undefined && typeof options.waitForCountUpdate !== "function") {
    throw new Error("DOM click equivalence action options.waitForCountUpdate must be a function when provided.");
  }

  return {
    resolveTarget: options.resolveTarget,
    readCount: options.readCount,
    waitForCountUpdate: options.waitForCountUpdate,
    targetLabel: normalizeTargetLabel(options.targetLabel),
  };
}

export function createDomClickEquivalenceAction(
  options: DomClickEquivalenceActionFactoryOptions,
): CoreToolActionDefinition {
  const normalizedOptions = normalizeOptions(options);

  return {
    type: "click",
    execute: async () => {
      const target = resolveTarget(normalizedOptions.resolveTarget, normalizedOptions.targetLabel);
      const beforeCount = await readCount(normalizedOptions.readCount, "before");
      target.click();
      if (normalizedOptions.waitForCountUpdate) {
        await normalizedOptions.waitForCountUpdate();
      }
      const afterCount = await readCount(normalizedOptions.readCount, "after");
      const increment = afterCount - beforeCount;

      if (increment !== 1) {
        throw new Error(
          `DOM click equivalence violated for "${normalizedOptions.targetLabel}": expected increment +1 but observed ${increment} (before=${beforeCount}, after=${afterCount}).`,
        );
      }

      const result: DomClickEquivalenceActionResult = {
        beforeCount,
        afterCount,
        increment,
      };

      return result;
    },
  };
}
