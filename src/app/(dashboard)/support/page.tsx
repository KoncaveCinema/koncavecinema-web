import type { Metadata } from "next";

import { SupportRequestsPage } from "@/features/support/requests/support-requests-page";

export const metadata: Metadata = { title: "Your requests" };

export default function Page() {
  return <SupportRequestsPage />;
}
