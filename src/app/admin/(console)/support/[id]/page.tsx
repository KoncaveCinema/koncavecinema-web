import type { Metadata } from "next";
import { Suspense } from "react";

import { SupportRequestPage } from "@/features/admin/support/request-page";
import { PageSkeleton } from "@/features/auth/require-session";

export const metadata: Metadata = { title: "Support request" };

/** One request. The id comes from the address, so the page streams in behind its skeleton. */
export default function Page({ params }: PageProps<"/admin/support/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SupportRequestPage params={params} />
    </Suspense>
  );
}
