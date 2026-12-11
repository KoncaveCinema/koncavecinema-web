import type { Metadata } from "next";

import { RequireStaff } from "@/features/admin/require-staff";
import { TurnoverPage } from "@/features/admin/money/turnover-page";

export const metadata: Metadata = { title: "Turnover" };

export default function Page() {
  return (
    <RequireStaff superAdmin>
      <TurnoverPage />
    </RequireStaff>
  );
}
