import { rm } from "node:fs/promises";

const RETRYABLE_CODES = new Set(["EBUSY", "EPERM", "ENOTEMPTY"]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isNodeError(value: unknown): value is { code?: string } {
  return typeof value === "object" && value !== null && "code" in value;
}

export async function safeRemoveDirectory(path: string, retries = 6, initialDelayMs = 50): Promise<void> {
  let delayMs = initialDelayMs;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      await rm(path, { recursive: true, force: true });
      return;
    } catch (error) {
      if (isNodeError(error) && error.code === "ENOENT") {
        return;
      }

      const retryable = isNodeError(error) && typeof error.code === "string" && RETRYABLE_CODES.has(error.code);
      const hasMoreAttempts = attempt < retries;

      if (!retryable || !hasMoreAttempts) {
        return;
      }

      await sleep(delayMs);
      delayMs *= 2;
    }
  }
}
