import type { ErrorEvent } from "@sentry/nextjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ApiError, ErrorCode } from "@/api/errors";

import { isReportable, keepReportable, reportError } from "./report";

const captureException = vi.fn();
vi.mock("@sentry/nextjs", () => ({ captureException, init: vi.fn(), setUser: vi.fn() }));
vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_SENTRY_DSN: "https://key@o1.ingest.de.sentry.io/1" },
}));

afterEach(() => vi.clearAllMocks());

const apiError = (status: number, code: string) =>
  new ApiError({ status, code, messages: [code], requestId: "web-123" });

const schemaError = (() => {
  try {
    z.object({ id: z.string() }).parse({});
  } catch (error) {
    return error;
  }
})();

describe("what reaches Sentry", () => {
  it("keeps bugs and drops refusals and lost connections", () => {
    expect(isReportable(apiError(500, ErrorCode.INTERNAL_ERROR))).toBe(true);
    expect(isReportable(schemaError)).toBe(true);
    expect(isReportable(new TypeError("x is undefined"))).toBe(true);

    expect(isReportable(apiError(409, "SEAT_TAKEN"))).toBe(false);
    expect(isReportable(apiError(401, ErrorCode.GOOGLE_CREDENTIAL_INVALID))).toBe(false);
    expect(isReportable(apiError(0, ErrorCode.NETWORK_ERROR))).toBe(false);
    expect(isReportable(apiError(502, ErrorCode.NETWORK_ERROR))).toBe(false);
  });

  it("drops what the browser cancelled on purpose", () => {
    expect(isReportable(new DOMException("The operation was aborted.", "AbortError"))).toBe(false);
    expect(isReportable(new DOMException("Not allowed", "NotAllowedError"))).toBe(true);
  });

  it("tags an API failure Sentry caught with the request ID, and drops a refusal", () => {
    const event: ErrorEvent = { type: undefined, tags: { turbopack: true } };
    expect(
      keepReportable(event, { originalException: apiError(503, ErrorCode.INTERNAL_ERROR) })?.tags,
    ).toEqual({ turbopack: true, request_id: "web-123" });
    expect(
      keepReportable({ type: undefined }, { originalException: apiError(404, "NOT_FOUND") }),
    ).toBe(null);
  });

  it("reports what the app caught, with the request ID, and nothing expected", async () => {
    reportError(apiError(409, "SEAT_TAKEN"));
    reportError(apiError(500, ErrorCode.INTERNAL_ERROR));
    // Sentry's module is fetched on first use, which a cold test run takes a while over
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledOnce(), { timeout: 5000 });
    expect(captureException).toHaveBeenCalledWith(expect.any(ApiError), {
      tags: { request_id: "web-123" },
    });
  });
});
