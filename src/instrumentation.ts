import * as Sentry from "@sentry/nextjs";

import { env } from "@/env";
import { dataCollection, keepReportable } from "@/lib/monitoring/report";

/**
 * Sentry on the server: errors while rendering a page or answering a request, reported by Next
 * through `onRequestError`. Errors only, no tracing, no personal data; without a DSN it stays
 * off. The release (the commit) is added at build time.
 *
 * It also forwards the browser's reports to Sentry (the browser sends them here, past ad
 * blockers): only reports for this app's own DSN, answered before the app sees the request.
 */
export function register(): void {
  if (!env.NEXT_PUBLIC_SENTRY_DSN) return;
  Sentry.init({
    dsn: env.NEXT_PUBLIC_SENTRY_DSN,
    environment: env.VERCEL_ENV ?? "development",
    integrations: [Sentry.serveTunnelIntegration()],
    dataCollection,
    beforeSend: keepReportable,
  });
}

export const onRequestError = Sentry.captureRequestError;
