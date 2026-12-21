import type { FailedActionResult } from "@/lib/server/action-errors";

/**
 * Production builds replace the message of an error thrown by a server action, so actions
 * return expected failures. This turns one back into an error with its readable message.
 */
export function requireActionSuccess<Success extends { ok: true }>(
  result: Success | FailedActionResult
): Success {
  if (!result.ok) {
    throw new Error(result.message);
  }
  return result;
}
