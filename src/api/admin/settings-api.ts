import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { http } from "../http";
import { settingSchema, turnoverReportSchema, type SettingValue } from "./settings-schemas";

/*
 * Finance and compliance (koncavecinema-api src/settings and src/compliance), super admin only:
 * the settings, the turnover report, each parsing its reply, and their hooks.
 */

/** GET /admin/settings: every setting, with its limits and who last changed it */
export async function listSettings() {
  return z.array(settingSchema).parse(await http({ url: "/admin/settings" }));
}

/**
 * PATCH /admin/settings/:key: prices change for new reservations only; sales already made keep
 * theirs. null clears a text, date or choice. Recorded in the audit log with the reason (5 to 500
 * characters)
 */
export async function updateSetting({
  key,
  value,
  reason,
}: {
  key: string;
  value: SettingValue;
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

/** GET /admin/reports/turnover: `months` from 1 to 24, oldest first */
export async function getTurnover(months: number) {
  return turnoverReportSchema.parse(
    await http({ url: "/admin/reports/turnover", params: { months } }),
  );
}

/* Hooks. Each waits for `enabled` (the super admin signed in). */

export function useSettings(enabled: boolean) {
  return useQuery({ queryKey: ["/admin/settings"], queryFn: listSettings, enabled });
}

export function useUpdateSetting() {
  return useMutation({ mutationKey: ["updateSetting"], mutationFn: updateSetting });
}

export function useTurnover(months: number, enabled: boolean) {
  return useQuery({
    queryKey: ["/admin/reports/turnover", { months }],
    queryFn: () => getTurnover(months),
    enabled,
    // Switching the range keeps the last report on screen until the next arrives
    placeholderData: (previous) => previous,
  });
}
