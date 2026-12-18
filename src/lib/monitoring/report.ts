import type { ErrorEvent, EventHint, init } from "@sentry/nextjs";

import { ErrorCode, isApiError } from "@/api/errors";
import { env } from "@/env";

/*
 * What reaches Sentry: bugs, not the everyday. An API refusal (a 4xx with its code) is an answer
 * the screen already handles, and a lost connection is the member's network; neither is ours to
 * fix. A 5xx from the API, a response that doesn't match our schema, and anything else thrown
 * are.
 */

/**
 * Nothing personal leaves with an error: Sentry would otherwise collect the member's details,
 * cookies, request headers and bodies, URL query parameters (which carry reset tokens and
 * `?next=` links) and the values of variables. The account ID, set by us, is all it gets.
 */
export const dataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  stackFrameVariables: false,
} satisfies NonNullable<Parameters<typeof init>[0]>["dataCollection"];

/** Whether an error is worth a report */
export function isReportable(error: unknown): boolean {
  // Something cancelled on purpose: a teaser paused or closed mid-load, a request no longer needed
  if (error instanceof DOMException && error.name === "AbortError") return false;
  if (isApiError(error)) return error.status >= 500 && error.code !== ErrorCode.NETWORK_ERROR;
  return true;
}

/** The API's request ID, so an event can be found in the API's logs */
function requestTags(error: unknown): Record<string, string> {
  return isApiError(error) && error.requestId ? { request_id: error.requestId } : {};
}

/**
 * Sentry's last look at every event it caught by itself (uncaught errors, unhandled
 * rejections): the everyday is dropped, an API failure gets its request ID
 */
export function keepReportable(event: ErrorEvent, hint: EventHint): ErrorEvent | null {
  const error = hint.originalException;
  if (!isReportable(error)) return null;
  event.tags = { ...event.tags, ...requestTags(error) };
  return event;
}

/**
 * Reports an error the app caught itself: a page that crashed, a query or a write that failed.
 * Sentry is fetched on first use (it is already loaded once the page has), so nothing here adds
 * to the first load; through the module that started it, not the whole SDK (which brings session
 * replay and feedback, unused). Before Sentry has started, or without a DSN, nothing is sent.
 */
export function reportError(error: unknown): void {
  if (!env.NEXT_PUBLIC_SENTRY_DSN || !isReportable(error)) return;
  void import("./start").then((monitoring) => monitoring.capture(error, requestTags(error)));
}
