import { Ticket } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { ConsoleShell } from "@/components/console/console-shell";
import { Button } from "@/components/ui/button";
import { ConfirmEmailRedirect } from "@/features/auth/confirm-email-redirect";
import { PageSkeleton, SignInRedirect } from "@/features/auth/require-session";

import { DashboardSidebar, DashboardTabs, DashboardTrail } from "./navigation";

/**
 * The member's own area (the dashboard, and support at /support, where emails link): the shared
 * console frame with the member's navigation. Signed-out visitors go to sign-in and come straight
 * back. The pages always render (so navigation stays instant and prerenderable); their data loads
 * only once someone is signed in, so nothing private is ever shown or requested without a session.
 */
export function DashboardFrame({ children }: { children: ReactNode }) {
  return (
    <ConsoleShell
      area="Dashboard"
      homeHref="/dashboard"
      account="dashboard"
      sidebar={<DashboardSidebar />}
      tabs={<DashboardTabs />}
      trail={<DashboardTrail />}
      actions={
        <Button asChild>
          <Link href="/movies">
            <Ticket data-icon="inline-start" />
            Book a screening
          </Link>
        </Button>
      }
    >
      <Suspense>
        <SignInRedirect />
        <ConfirmEmailRedirect />
      </Suspense>
      <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
    </ConsoleShell>
  );
}
