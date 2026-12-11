import * as Sentry from "@sentry/nextjs";

import { env } from "@/env";
import { useSession } from "@/features/auth/session";

import { dataCollection, keepReportable } from "./report";

/**
 * Starts Sentry in the browser. `instrumentation-client.ts` fetches this module once the page has
 * loaded, so Sentry never weighs on the first load; an error in the first moments of a visit,
 * before it arrives, goes unreported.
 *
 * Errors only: no performance tracing and no session replay. No personal data either: the
 * member's ID identifies the account, never their email, name or IP address.
 */
export function startMonitoring(): void {
  Sentry.init({
    dsn: env.NEXT_PUBLIC_SENTRY_DSN,
    environment: env.NEXT_PUBLIC_VERCEL_ENV ?? "development",
    release: env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
    dataCollection,
    integrations: (defaults) =>
      defaults.filter((integration) => integration.name !== "BrowserTracing"),
    beforeSend: keepReportable,
  });

  // Whose error it was, by account ID only, following sign-in and sign-out
  const follow = (user: { id: string } | null) => Sentry.setUser(user ? { id: user.id } : null);
  follow(useSession.getState().user);
  useSession.subscribe((state) => follow(state.user));
}
