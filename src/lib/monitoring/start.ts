// Named imports: what the browser needs of Sentry, and nothing else
import { captureException, init, setUser } from "@sentry/nextjs";

import { env } from "@/env";
import { useSession } from "@/features/auth/session";

import { dataCollection, keepReportable } from "./report";

/** Sentry's defaults that aren't error reporting: performance tracing and session counting */
const UNWANTED = new Set(["BrowserTracing", "BrowserSession"]);

/**
 * Starts Sentry in the browser. `instrumentation-client.ts` fetches this module once the page has
 * loaded, so Sentry never weighs on the first load; an error in the first moments of a visit,
 * before it arrives, goes unreported.
 *
 * Errors only: no performance tracing, no session replay, and no session counting (which would
 * send a message on every page load). No personal data either: the member's ID identifies the
 * account, never their email, name or IP address.
 *
 * Reports go to this site, which forwards them to Sentry (`serveTunnelIntegration` in
 * `instrumentation.ts`): ad blockers drop requests to Sentry's own address, not to ours.
 */
export function startMonitoring(): void {
  init({
    dsn: env.NEXT_PUBLIC_SENTRY_DSN,
    environment: env.NEXT_PUBLIC_VERCEL_ENV ?? "development",
    release: env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
    tunnel: true,
    dataCollection,
    integrations: (defaults) => defaults.filter((integration) => !UNWANTED.has(integration.name)),
    beforeSend: keepReportable,
  });

  // Whose error it was, by account ID only, following sign-in and sign-out
  const follow = (user: { id: string } | null) => setUser(user ? { id: user.id } : null);
  follow(useSession.getState().user);
  useSession.subscribe((state) => follow(state.user));
}

/** Reports an error the app caught itself (`reportError`), with the API's request ID if any */
export function capture(error: unknown, tags: Record<string, string>): void {
  captureException(error, { tags });
}
