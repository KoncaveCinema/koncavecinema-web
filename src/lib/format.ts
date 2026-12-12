/*
 * Display formatting: money, NFVCB ratings and showtimes. Plain functions, no React, safe on
 * the server and the client.
 */

import type { AgeRating } from "@/types/domain";

/* Money */

const formatters = new Map<string, Intl.NumberFormat>();

/**
 * Formats an amount exactly as the API gives it: `₦5,000`, `₦5,177.67`. The payment processing
 * fee adds kobo, and the price shown must match what Paystack charges, so it is never rounded.
 * Amounts arrive as numbers or numeric strings (Prisma decimals).
 */
export function formatMoney(amount: number | string, currency = "NGN"): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  // Whole naira, or exactly two decimals: never "₦1,234.5"
  const digits = Number.isInteger(value) ? 0 : 2;
  const key = `${currency}:${digits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    formatters.set(key, formatter);
  }
  return formatter.format(value);
}

/* NFVCB ratings */

const RATINGS: Record<AgeRating, { label: string; description: string }> = {
  G: { label: "G", description: "General exhibition" },
  PG: { label: "PG", description: "Parental guidance" },
  TWELVE_PLUS: { label: "12", description: "Not for children under 12" },
  FIFTEEN_PLUS: { label: "15", description: "Not for children under 15" },
  EIGHTEEN_PLUS: { label: "18", description: "Adults only, 18 and over" },
};

export function ratingLabel(rating: AgeRating): string {
  return RATINGS[rating]?.label ?? rating;
}

export function ratingDescription(rating: AgeRating): string {
  return RATINGS[rating]?.description ?? "Classified by the NFVCB";
}

/* Showtimes */

/**
 * Showtime and countdown text. Times render in the viewer's timezone once the page is running in
 * the browser; before that (server render, first paint) they render in Lagos time, the
 * platform's home timezone, so server and client markup always match.
 */
export const HOME_TIME_ZONE = "Africa/Lagos";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const dateFormats = new Map<string, Intl.DateTimeFormat>();

/**
 * A date formatter, made once per locale and options and then reused. Making one is slow, and the
 * time labels on a page format again every second
 */
export function dateFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = dateFormats.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    dateFormats.set(key, formatter);
  }
  return formatter;
}

function zone(timeZone: string | undefined): string | undefined {
  return timeZone ?? HOME_TIME_ZONE;
}

/** "8:00 PM" */
export function formatClock(iso: string, timeZone?: string): string {
  return dateFormat("en-NG", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: zone(timeZone),
  }).format(new Date(iso));
}

/** "Sat 25 Oct" */
export function formatDay(iso: string, timeZone?: string): string {
  return dateFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: zone(timeZone),
  }).format(new Date(iso));
}

/** "Oct 28" for premiere ribbons */
export function formatShortDate(iso: string, timeZone?: string): string {
  return dateFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: zone(timeZone),
  })
    .format(new Date(iso))
    .toUpperCase();
}

/**
 * A coming-soon film's expected premiere: "20 January", with the year when it isn't this year in
 * Lagos ("20 January 2027"). `day` is a Lagos calendar day ("2027-01-20"), read as that date
 * with no timezone shift. Without `now` (the page before it's interactive), no year.
 */
export function formatPremiereDay(day: string, now: number | null): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const thisYear =
    now === null
      ? year
      : Number(dateFormat("en-GB", { year: "numeric", timeZone: HOME_TIME_ZONE }).format(now));
  return dateFormat("en-GB", {
    day: "numeric",
    month: "long",
    ...(year !== thisYear && { year: "numeric" }),
    timeZone: "UTC",
  }).format(Date.UTC(year, month - 1, date));
}

/** "2026-10-28": the calendar day of a moment in a timezone, for grouping by day */
export function dayKey(time: number, timeZone?: string): string {
  return dateFormat("en-CA", { timeZone: zone(timeZone) }).format(new Date(time));
}

/**
 * "Today", "Tomorrow" or "Sat 25 Oct". Relative words need the current time, so without it
 * (server render) the calendar date is used.
 */
export function formatRelativeDay(iso: string, now: number | null, timeZone?: string): string {
  if (now === null) return formatDay(iso, timeZone);
  const target = dayKey(new Date(iso).getTime(), timeZone);
  if (target === dayKey(now, timeZone)) return "Today";
  if (target === dayKey(now + DAY, timeZone)) return "Tomorrow";
  return formatDay(iso, timeZone);
}

/** "Today, 8:00 PM" */
export function formatShowtime(iso: string, now: number | null, timeZone?: string): string {
  return `${formatRelativeDay(iso, now, timeZone)}, ${formatClock(iso, timeZone)}`;
}

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * Time until a start: "08:42" under an hour (a ticking marquee), "3h 10m" under a day,
 * "2 days" beyond that.
 */
export function formatCountdown(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < HOUR) {
    const totalSeconds = Math.floor(safe / 1000);
    return `${pad(Math.floor(totalSeconds / 60))}:${pad(totalSeconds % 60)}`;
  }
  if (safe < DAY) {
    const hours = Math.floor(safe / HOUR);
    const minutes = Math.floor((safe % HOUR) / MINUTE);
    return minutes ? `${hours}h ${pad(minutes)}m` : `${hours}h`;
  }
  const days = Math.floor(safe / DAY);
  return `${days} ${days === 1 ? "day" : "days"}`;
}

/** Time since a start: "22m", "1h 05m" */
export function formatElapsed(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / MINUTE));
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}m`;
}

/* Console times: staff and support work from anywhere, so the console always shows Lagos time
   and names it. Lagos is UTC+1 all year (no daylight saving), so the WAT label is always right. */

/**
 * "Fri 7 Nov, 7:00 pm WAT", with the year: "Fri 7 Nov 2026, 7:00 pm WAT", or with an end on
 * the same day: "Fri 7 Nov, 7:00 pm to 9:00 pm WAT"
 */
export function formatLagosDateTime(
  iso: string,
  options: { year?: boolean; until?: string } = {},
): string {
  // Assembled from parts: en-GB adds a comma after the weekday only when the year is shown
  const parts = dateFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: HOME_TIME_ZONE,
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  const date = [part("weekday"), part("day"), part("month"), options.year ? part("year") : ""]
    .filter(Boolean)
    .join(" ");
  const clock = dateFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: HOME_TIME_ZONE,
  });
  const time = clock.format(new Date(iso));
  const end = options.until ? ` to ${clock.format(new Date(options.until))}` : "";
  return `${date}, ${time}${end} WAT`;
}

/** "7 Nov 2026" */
export function formatLagosDate(iso: string): string {
  return dateFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: HOME_TIME_ZONE,
  }).format(new Date(iso));
}

/** A moment as a date and a time input show it in Lagos: { date: "2026-11-07", time: "19:00" } */
export function lagosInputs(iso: string): { date: string; time: string } {
  const parts = dateFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: HOME_TIME_ZONE,
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

/** A Lagos date and time, as typed by staff, as the ISO moment the API takes */
export function fromLagosInputs(date: string, time: string): string {
  // Lagos is UTC+1 all year
  return new Date(`${date}T${time}:00+01:00`).toISOString();
}

/** "1h 58m" for runtimes */
export function formatRuntime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${pad(rest)}m` : `${hours}h`;
}
