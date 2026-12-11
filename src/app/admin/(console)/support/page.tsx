import type { Metadata } from "next";

import { SupportQueuePage } from "@/features/admin/support/queue-page";

export const metadata: Metadata = { title: "Support" };

export default function Page() {
  return <SupportQueuePage />;
}
