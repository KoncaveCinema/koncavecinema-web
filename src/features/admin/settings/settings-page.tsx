"use client";

import { cn } from "cn";

import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/console/confirm-dialog";
import { PageHeader } from "@/components/console/page-header";
import { Panel } from "@/components/console/panel";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { fieldClass } from "@/features/auth/form-parts";
import { ErrorCode, type ApiError } from "@/api";
import { formatLagosDate, formatMoney } from "@/lib/format";

import type { NumberSetting, Setting } from "@/api/admin/settings-schemas";
import { useSettings, useUpdateSetting } from "@/api/admin/settings-api";
import { useSuperAdminSignedIn } from "../require-staff";

const GROUP_TITLES: Record<string, string> = { tax: "Tax", pricing: "Pricing" };

/** A group's title; one the page doesn't know yet shows under its own name */
export function groupTitle(group: string): string {
  return GROUP_TITLES[group] ?? group.charAt(0).toUpperCase() + group.slice(1);
}

/** The settings in the API's order, one list per group in the order the groups first appear */
export function groupSettings(settings: Setting[]): [string, Setting[]][] {
  const groups = new Map<string, Setting[]>();
  for (const setting of settings) {
    groups.set(setting.group, [...(groups.get(setting.group) ?? []), setting]);
  }
  return [...groups];
}

/** A value as people read it: On, 7.5%, ₦2,500 */
export function settingValueLabel(setting: Setting, value: boolean | number): string {
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (setting.type === "number" && setting.unit === "naira") return formatMoney(value);
  return `${value}%`;
}

/** What's wrong with a number as typed, against the setting's limits; null when it's fine */
export function numberProblem(text: string, setting: NumberSetting): string | null {
  const limits =
    setting.unit === "naira"
      ? `between ${formatMoney(setting.min)} and ${formatMoney(setting.max)}`
      : `between ${setting.min}% and ${setting.max}%`;
  const places =
    setting.decimals === 0
      ? ", in whole numbers"
      : `, up to ${setting.decimals} decimal place${setting.decimals === 1 ? "" : "s"}`;
  const rule = `Enter a value ${limits}${places}.`;
  if (!/^\d+(\.\d+)?$/.test(text.trim())) return rule;
  const value = Number(text);
  const decimals = text.trim().split(".")[1]?.length ?? 0;
  if (value < setting.min || value > setting.max || decimals > setting.decimals) return rule;
  return null;
}

function refusal(error: ApiError, retry: () => void) {
  if (error.is(ErrorCode.SETTING_NOT_FOUND)) {
    retry();
    return "That setting no longer exists. The list has been refreshed.";
  }
  if (error.is(ErrorCode.SETTING_UNCHANGED)) return "It's already set to that value.";
  if (error.is(ErrorCode.RATE_LIMITED)) {
    return "Too many changes in a minute. Wait a moment, then try again.";
  }
  if (error.is(ErrorCode.VALIDATION_FAILED)) return error.messages.join(" ");
  // SETTING_INVALID and anything else: the API's message names the limit or the conflict
  return error.message;
}

/** Who last changed it and when, or that it's still the default */
function History({ setting }: { setting: Setting }) {
  if (setting.isDefault || !setting.updatedAt) {
    return <span className="rounded-full bg-white/8 px-2 py-0.5 text-white/60">Default</span>;
  }
  return (
    <span>
      Changed {formatLagosDate(setting.updatedAt)}
      {setting.updatedBy && ` by ${setting.updatedBy.email}`}
    </span>
  );
}

/** One setting: what it is, its control, and Save once the value differs */
function SettingRow({ setting, onRetry }: { setting: Setting; onRetry: () => void }) {
  const update = useUpdateSetting();
  const [draft, setDraft] = useState<boolean | string>(
    setting.type === "boolean" ? setting.value : String(setting.value),
  );
  const [confirming, setConfirming] = useState(false);
  const id = `setting-${setting.key}`;

  const problem =
    setting.type === "number" && typeof draft === "string" ? numberProblem(draft, setting) : null;
  const next = typeof draft === "boolean" ? draft : Number(draft);
  const changed = !problem && next !== setting.value;

  return (
    <li className="grid gap-4 px-5 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:px-6">
      <div className="min-w-0">
        <label htmlFor={id} className="font-semibold">
          {setting.label}
        </label>
        <p className="mt-1 text-sm text-pretty text-white/60">{setting.description}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/45">
          <History setting={setting} />
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:items-end">
        <div className="flex items-center gap-3">
          {setting.type === "boolean" ? (
            <Switch
              id={id}
              checked={draft === true}
              onCheckedChange={(checked) => setDraft(checked)}
            />
          ) : (
            <div className="relative w-40">
              {setting.unit === "naira" && (
                <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-sm text-white/50">
                  ₦
                </span>
              )}
              <input
                id={id}
                inputMode={setting.decimals === 0 ? "numeric" : "decimal"}
                value={String(draft)}
                onChange={(event) => setDraft(event.target.value)}
                aria-invalid={problem ? true : undefined}
                aria-describedby={problem ? `${id}-problem` : undefined}
                className={cn(
                  fieldClass,
                  "text-right tabular-nums",
                  setting.unit === "naira" ? "pl-8" : "pr-9",
                )}
              />
              {setting.unit === "percent" && (
                <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-white/50">
                  %
                </span>
              )}
            </div>
          )}
          <Button size="sm" disabled={!changed} onClick={() => setConfirming(true)}>
            Save
          </Button>
        </div>
        {problem && (
          <p id={`${id}-problem`} className="max-w-64 text-xs text-[#ff5a63] sm:text-right">
            {problem}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Change ${setting.label.toLowerCase()} to ${settingValueLabel(setting, next)}?`}
        consequences={[
          "Applies to new reservations only. Tickets already sold keep their price.",
          "Recorded in the audit log with your reason.",
        ]}
        confirmLabel="Save change"
        pendingLabel="Saving…"
        reason={{ label: "Reason (audit log only)", min: 5, max: 500 }}
        explainError={(error) => refusal(error, onRetry)}
        onConfirm={async (reason) => {
          const saved = await update.mutateAsync({ key: setting.key, value: next, reason });
          toast.success(`${setting.label} set to ${settingValueLabel(saved, saved.value)}`);
        }}
      />
    </li>
  );
}

/**
 * /admin/settings: the finance and compliance values the super admin sets, drawn from the API's
 * list so a new setting shows without a change here. Each change asks for a reason and applies
 * to new reservations only.
 */
export function SettingsPage() {
  const settings = useSettings(useSuperAdminSignedIn());
  const retry = () => void settings.refetch();

  return (
    <>
      <PageHeader
        eyebrow="Super admin"
        title="Finance and compliance"
        description="Tax and pricing rules for new reservations. Tickets already sold keep the price they were sold at."
      />
      {settings.isPending ? (
        <div aria-busy="true" aria-label="Loading" className="space-y-6">
          <div className="h-64 rounded-2xl bg-white/3" />
          <div className="h-96 rounded-2xl bg-white/3" />
        </div>
      ) : settings.isError ? (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-white/70">
            We couldn&apos;t load the settings.
            <Button size="sm" variant="outline" onClick={retry}>
              Try again
            </Button>
          </div>
        </Panel>
      ) : (
        <div className="space-y-6">
          {groupSettings(settings.data).map(([group, items]) => (
            <Panel key={group} id={`group-${group}`} title={groupTitle(group)} flush>
              <ul className="divide-y divide-white/6">
                {items.map((setting) => (
                  // Keyed by value too: a saved change starts the row's draft afresh
                  <SettingRow
                    key={`${setting.key}:${String(setting.value)}`}
                    setting={setting}
                    onRetry={retry}
                  />
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}
