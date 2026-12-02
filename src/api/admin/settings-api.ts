import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { http } from "../http";
import { settingSchema } from "./settings-schemas";

/*
 * Finance and compliance settings (koncavecinema-api src/settings), super admin only, each
 * parsing its reply, and their hooks.
 */

/** GET /admin/settings: every setting, with its limits and who last changed it */
export async function listSettings() {
  return z.array(settingSchema).parse(await http({ url: "/admin/settings" }));
}

/**
 * PATCH /admin/settings/:key: new reservations only; sales already made keep their price.
 * Recorded in the audit log with the reason (5 to 500 characters)
 */
export async function updateSetting({
  key,
  value,
  reason,
}: {
  key: string;
  value: boolean | number;
  reason: string;
}) {
  return settingSchema.parse(
    await http({
      url: `/admin/settings/${encodeURIComponent(key)}`,
      method: "PATCH",
      data: { value, reason },
    }),
  );
}

/* Hooks. The list waits for `enabled` (the super admin signed in). */

export function useSettings(enabled: boolean) {
  return useQuery({ queryKey: ["/admin/settings"], queryFn: listSettings, enabled });
}

export function useUpdateSetting() {
  return useMutation({ mutationKey: ["updateSetting"], mutationFn: updateSetting });
}
