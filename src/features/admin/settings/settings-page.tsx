"use client";

import { cn } from "cn";
import { BellRing } from "lucide-react";

import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/console/confirm-dialog";
import { PageHeader } from "@/components/console/page-header";
import { Panel } from "@/components/console/panel";
import { DatePicker, OptionSelect } from "@/components/console/pickers";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { fieldClass } from "@/features/auth/form-parts";
import { ErrorCode, type ApiError } from "@/api";
import { formatLagosDate, formatMoney } from "@/lib/format";

import type {
  NumberSetting,
  Setting,
  SettingValue,
  TextSetting,
} from "@/api/admin/settings-schemas";
import { useSettings, useUpdateSetting } from "@/api/admin/settings-api";
import { useSuperAdminSignedIn } from "../require-staff";

/** The sections in the order the page shows them; an unknown group follows, under its name */
const GROUPS: Record<string, string> = {
  tax: "Tax",
  pricing: "Pricing",
  payouts: "Payouts",
  refunds: "Refunds",
  members: "Members",
  support: "Support",
  compliance: "Compliance register",
};
const GROUP_ORDER = Object.keys(GROUPS);

/** Groups whose changes alter what a ticket costs */
const PRICE_GROUPS = ["tax", "pricing"];

const REMINDER_NOTE =
  "Super admins are emailed 60, 30 and 7 days before, on the day, and weekly once passed.";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A group's title; one the page doesn't know yet shows under its own name */
export function groupTitle(group: string): string {
  return GROUPS[group] ?? group.charAt(0).toUpperCase() + group.slice(1);
}

/** One list per group, known groups in the page's order, then others as they first appear */
export function groupSettings(settings: Setting[]): [string, Setting[]][] {
  const groups = new Map<string, Setting[]>();
  for (const setting of settings) {
    groups.set(setting.group, [...(groups.get(setting.group) ?? []), setting]);
  }
  const rank = (group: string) => {
    const index = GROUP_ORDER.indexOf(group);
    return index === -1 ? GROUP_ORDER.length : index;
  };
  return [...groups].sort(([a], [b]) => rank(a) - rank(b));
}

/** A number in its unit: 7.5%, ₦2,500, 7 days, 1 minute, 3 requests */
function inUnit(value: number, unit: string): string {
  if (unit === "naira") return formatMoney(value);
  if (unit === "percent") return `${value}%`;
  // Units arrive in the plural; one of anything drops the "s"
  return `${value} ${value === 1 && unit.endsWith("s") ? unit.slice(0, -1) : unit}`;
}

/** A value as people read it: On, 7.5%, ₦2,500, 30 minutes, 1 Mar 2027, Not set */
export function settingValueLabel(setting: Setting, value: SettingValue): string {
  // An empty field (a date not chosen yet) reads like a cleared value
  if (value === null || value === "") return "Not set";
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (typeof value === "number") {
    return setting.type === "number" ? inUnit(value, setting.unit) : String(value);
  }
  // Only a real day is formatted; anything else is shown as it is rather than breaking the page
  if (setting.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return formatLagosDate(`${value}T12:00:00+01:00`);
  }
  if (setting.type === "choice") {
    return setting.options.find((option) => option.value === value)?.label ?? value;
  }
  return value;
}

/** A label inside a sentence: "VAT rate" stays, "Payout hold period" becomes "payout hold…" */
function inSentence(label: string): string {
  return /^[A-Z]{2}/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

/** What's wrong with a number as typed, against the setting's limits; null when it's fine */
export function numberProblem(text: string, setting: NumberSetting): string | null {
  const limits =
    setting.unit === "naira" || setting.unit === "percent"
      ? `between ${inUnit(setting.min, setting.unit)} and ${inUnit(setting.max, setting.unit)}`
      : `between ${setting.min} and ${setting.max} ${setting.unit}`;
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

/** What's wrong with text as typed (already trimmed); null when it's fine or empty */
export function textProblem(text: string, setting: TextSetting): string | null {
  if (text.length > setting.maxLength) return `Keep it to ${setting.maxLength} characters.`;
  if (text && setting.format === "email" && !EMAIL_PATTERN.test(text)) {
    return "Enter an email address, like name@example.com.";
  }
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
  // SETTING_INVALID and anything else: the API's message names the limit, format or conflict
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

/** The value as typed, in the shape the API takes; text is trimmed, as the API refuses spaces */
function draftValue(setting: Setting, draft: boolean | string): SettingValue {
  if (typeof draft === "boolean") return draft;
  if (setting.type === "number") return Number(draft);
  return draft.trim();
}

/** The setting's control: a switch, a number in its unit, text, a day or a choice */
function Control({
  id,
  setting,
  draft,
  onChange,
  problem,
}: {
  id: string;
  setting: Setting;
  draft: boolean | string;
  onChange: (draft: boolean | string) => void;
  problem: string | null;
}) {
  const invalid = {
    "aria-invalid": problem ? true : undefined,
    "aria-describedby": problem ? `${id}-problem` : undefined,
  };
  const text = typeof draft === "string" ? draft : "";

  switch (setting.type) {
    case "boolean":
      return <Switch id={id} checked={draft === true} onCheckedChange={onChange} />;
    case "number": {
      const suffix =
        setting.unit === "percent" ? "%" : setting.unit === "naira" ? null : setting.unit;
      return (
        <div className="relative w-44">
          {setting.unit === "naira" && (
            <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-sm text-white/50">
              ₦
            </span>
          )}
          <input
            id={id}
            inputMode={setting.decimals === 0 ? "numeric" : "decimal"}
            value={text}
            onChange={(event) => onChange(event.target.value)}
            {...invalid}
            className={cn(
              fieldClass,
              "text-right tabular-nums",
              setting.unit === "naira" ? "pl-8" : setting.unit === "percent" ? "pr-9" : "pr-20",
            )}
          />
          {suffix && (
            <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-white/50">
              {suffix}
            </span>
          )}
        </div>
      );
    }
    case "text":
      return (
        <input
          id={id}
          type={setting.format === "email" ? "email" : "text"}
          inputMode={setting.format === "email" ? "email" : undefined}
          autoComplete="off"
          maxLength={setting.maxLength}
          placeholder="Not set"
          value={text}
          onChange={(event) => onChange(event.target.value)}
          {...invalid}
          className={cn(fieldClass, "w-full sm:w-72")}
        />
      );
    case "date":
      return (
        <DatePicker
          id={id}
          value={text}
          onChange={onChange}
          placeholder="Not set"
          className="w-full sm:w-52"
        />
      );
    case "choice":
      return (
        <OptionSelect
          id={id}
          value={text}
          onChange={onChange}
          options={setting.options}
          placeholder="Not set"
          className="w-full sm:w-72"
        />
      );
  }
}

/** One setting: what it is, its control, Save once the value differs, and Clear when it can */
function SettingRow({ setting, onRetry }: { setting: Setting; onRetry: () => void }) {
  const update = useUpdateSetting();
  const [draft, setDraft] = useState<boolean | string>(
    typeof setting.value === "boolean" ? setting.value : String(setting.value ?? ""),
  );
  // The change being confirmed: the typed value, or null to clear it
  const [confirming, setConfirming] = useState<{ value: SettingValue } | null>(null);
  const id = `setting-${setting.key}`;

  const next = draftValue(setting, draft);
  const problem =
    setting.type === "number" && typeof draft === "string"
      ? numberProblem(draft, setting)
      : setting.type === "text" && typeof next === "string"
        ? textProblem(next, setting)
        : null;
  // An emptied field is cleared with Clear, not saved as empty text
  const changed = !problem && next !== "" && next !== setting.value;
  // Only a setting that starts empty can be emptied again; one with a default (the payout method)
  // always holds one of its options
  const clearable =
    setting.type !== "boolean" &&
    setting.type !== "number" &&
    setting.value !== null &&
    setting.defaultValue === null;
  const clearing = confirming?.value === null;

  return (
    <li className="grid gap-4 px-5 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:px-6">
      <div className="min-w-0">
        <label htmlFor={id} className="font-semibold">
          {setting.label}
        </label>
        <p className="mt-1 text-sm text-pretty text-white/60">{setting.description}</p>
        {setting.type === "date" && setting.remind && (
          <p className="mt-2 flex gap-2 text-xs text-pretty text-white/55">
            <BellRing aria-hidden="true" className="mt-px size-3.5 shrink-0 text-gold" />
            {REMINDER_NOTE}
          </p>
        )}
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/45">
          {!setting.inEffect && (
            <span className="rounded-full bg-gold/12 px-2 py-0.5 font-medium text-gold">
              Not applied yet
            </span>
          )}
          <History setting={setting} />
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:items-end">
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:justify-end">
          <Control id={id} setting={setting} draft={draft} onChange={setDraft} problem={problem} />
          <div className="flex items-center gap-2">
            {clearable && (
              <Button size="sm" variant="ghost" onClick={() => setConfirming({ value: null })}>
                Clear
              </Button>
            )}
            <Button size="sm" disabled={!changed} onClick={() => setConfirming({ value: next })}>
              Save
            </Button>
          </div>
        </div>
        {problem && (
          <p id={`${id}-problem`} className="max-w-72 text-xs text-[#ff5a63] sm:text-right">
            {problem}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={
          clearing
            ? `Clear ${inSentence(setting.label)}?`
            : `Change ${inSentence(setting.label)} to ${settingValueLabel(setting, confirming?.value ?? next)}?`
        }
        consequences={[
          ...(PRICE_GROUPS.includes(setting.group)
            ? ["Applies to new reservations only. Tickets already sold keep their price."]
            : []),
          "Recorded in the audit log with your reason.",
        ]}
        confirmLabel={clearing ? "Clear it" : "Save change"}
        pendingLabel={clearing ? "Clearing…" : "Saving…"}
        reason={{ label: "Reason (audit log only)", min: 5, max: 500 }}
        explainError={(error) => refusal(error, onRetry)}
        onConfirm={async (reason) => {
          const value = confirming?.value ?? null;
          const saved = await update.mutateAsync({ key: setting.key, value, reason });
          toast.success(
            saved.value === null
              ? `${setting.label} cleared`
              : `${setting.label} set to ${settingValueLabel(saved, saved.value)}`,
          );
        }}
      />
    </li>
  );
}

/**
 * /admin/settings: the finance rules and the compliance register the super admin keeps, drawn
 * from the API's list so a new setting shows without a change here. Each change asks for a
 * reason; price changes apply to new reservations only.
 */
export function SettingsPage() {
  const settings = useSettings(useSuperAdminSignedIn());
  const retry = () => void settings.refetch();

  return (
    <>
      <PageHeader
        eyebrow="Super admin"
        title="Finance and compliance"
        description="Tax, pricing and payout rules, and the company's licences and registrations. Tickets already sold keep the price they were sold at."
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
