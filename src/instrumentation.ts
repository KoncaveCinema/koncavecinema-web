import * as Sentry from "@sentry/nextjs";

import { env } from "@/env";
import { dataCollection, keepReportable } from "@/lib/monitoring/report";

/**
 * Sentry on the server: errors while rendering a page or answering a request, reported by Next
 * through `onRequestError`. Errors only, no tracing, no personal data; without a DSN it stays
 * off. The release (the commit) is added at build time.
 */
export function register(): void {
  if (!env.NEXT_PUBLIC_SENTRY_DSN) return;
  Sentry.init({
    dsn: env.NEXT_PUBLIC_SENTRY_DSN,
    environment: env.VERCEL_ENV ?? "development",
    dataCollection,
    beforeSend: keepReportable,
  });
}

export const onRequestError = Sentry.captureRequestError;
