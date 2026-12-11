import { formatClock, formatDay } from "@/lib/format";

import type { SupportStatus } from "@/api/support/support-schemas";

/* Support requests in plain words, shared by the member's pages and the studio's. */

/** "Sat 25 Oct, 8:00 PM" in the member's own time zone (undefined until the clock is known) */
export function formatMoment(iso: string, timeZone?: string): string {
  return `${formatDay(iso, timeZone)}, ${formatClock(iso, timeZone)}`;
}

/** A status as the member reads it; staff see the same words */
export const STATUS_LABELS: Record<SupportStatus, string> = {
  OPEN: "Waiting for support",
  IN_PROGRESS: "Support is on it",
  AWAITING_MEMBER: "Waiting for your reply",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

/** Staff read "your reply" as the member's */
export const STAFF_STATUS_LABELS: Record<SupportStatus, string> = {
  ...STATUS_LABELS,
  AWAITING_MEMBER: "Waiting for the member",
};

/** Each status's badge: blue while support has it, gold while the member does, grey once done */
export const STATUS_TONES: Record<SupportStatus, string> = {
  OPEN: "bg-sky-400/12 text-sky-300",
  IN_PROGRESS: "bg-sky-400/12 text-sky-300",
  AWAITING_MEMBER: "bg-gold/12 text-gold",
  RESOLVED: "bg-lobby/12 text-lobby",
  CLOSED: "bg-white/8 text-white/60",
};

/** How staff appear to the member, whoever wrote */
export const SUPPORT_NAME = "Koncave support";
