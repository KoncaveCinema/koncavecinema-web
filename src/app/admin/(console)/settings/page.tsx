import type { Metadata } from "next";

import { RequireStaff } from "@/features/admin/require-staff";
import { SettingsPage } from "@/features/admin/settings/settings-page";

export const metadata: Metadata = { title: "Finance and compliance" };

export default function Page() {
  return (
    <RequireStaff superAdmin>
      <SettingsPage />
    </RequireStaff>
  );
}
