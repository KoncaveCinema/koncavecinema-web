import type { Metadata } from "next";

import { NewSupportRequestPage } from "@/features/support/requests/new-request-page";

export const metadata: Metadata = { title: "New request" };

export default function Page() {
  return <NewSupportRequestPage />;
}
