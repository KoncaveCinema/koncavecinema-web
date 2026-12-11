import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/features/auth/require-session";
import { SupportRequestPage } from "@/features/support/requests/support-request-page";

export const metadata: Metadata = { title: "Request" };

/** One request. The id comes from the address, so the page streams in behind its skeleton. */
export default function Page({ params }: PageProps<"/support/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SupportRequestPage params={params} />
    </Suspense>
  );
}
