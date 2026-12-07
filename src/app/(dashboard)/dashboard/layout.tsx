import type { Metadata } from "next";

import { DashboardFrame } from "@/features/dashboard/dashboard-frame";

// A member's own area: never indexed (robots.ts disallows it too)
export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · Dashboard · Koncave Cinema" },
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return <DashboardFrame>{children}</DashboardFrame>;
}
