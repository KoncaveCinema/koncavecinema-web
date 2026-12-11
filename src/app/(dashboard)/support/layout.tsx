import type { Metadata } from "next";

import { DashboardFrame } from "@/features/dashboard/dashboard-frame";

// The member's support requests, at the address support emails link to: never indexed
export const metadata: Metadata = {
  title: { default: "Support", template: "%s · Support · Koncave Cinema" },
  robots: { index: false, follow: false },
};

export default function SupportLayout({ children }: LayoutProps<"/support">) {
  return <DashboardFrame>{children}</DashboardFrame>;
}
