import { toCsv } from "@/lib/csv";

import type { TurnoverMonth, TurnoverReport } from "@/api/admin/settings-schemas";

/* The turnover page's rules: its ranges, month names, the threshold bar and the CSV. */

export const TURNOVER_RANGES = [6, 12, 24] as const;

/** "2026-12" as "Dec 2026" */
export function monthLabel(month: string): string {
  const [year, index] = month.split("-").map(Number) as [number, number];
  const name = new Date(Date.UTC(year, index - 1, 1)).toLocaleString("en-GB", {
    month: "short",
    timeZone: "UTC",
  });
  return `${name} ${year}`;
}

/** A short amount for marks and axes: ₦80m, ₦1.25bn, ₦450k, ₦900 */
export function compactNaira(amount: number): string {
  const short = (value: number, suffix: string) =>
    `₦${Number(value.toFixed(2)).toLocaleString("en-GB")}${suffix}`;
  if (amount >= 1e9) return short(amount / 1e9, "bn");
  if (amount >= 1e6) return short(amount / 1e6, "m");
  if (amount >= 1e3) return short(amount / 1e3, "k");
  return short(amount, "");
}

/** Every column of the months added up */
export function turnoverTotals(months: TurnoverMonth[]): Omit<TurnoverMonth, "month"> {
  const sum = (pick: (month: TurnoverMonth) => number) =>
    Math.round(months.reduce((total, month) => total + pick(month), 0) * 100) / 100;
  return {
    payments: sum((month) => month.payments),
    gross: sum((month) => month.gross),
    vat: sum((month) => month.vat),
    gatewayFees: sum((month) => month.gatewayFees),
    platformShare: sum((month) => month.platformShare),
    producerShare: sum((month) => month.producerShare),
    refunds: {
      count: sum((month) => month.refunds.count),
      amount: sum((month) => month.refunds.amount),
    },
  };
}

/**
 * The threshold bar's scale: the VAT threshold fills it, unless sales have gone past it. Each
 * mark is a share of the bar, 0 to 1
 */
export function thresholdScale({ gross, alertAt, vatThreshold }: TurnoverReport["last12Months"]) {
  const top = Math.max(vatThreshold, gross, alertAt) || 1;
  return { gross: gross / top, alert: alertAt / top, threshold: vatThreshold / top };
}

/** The report as a spreadsheet: one row per month, oldest first, then the total */
export function turnoverCsv(report: TurnoverReport): string {
  const header = [
    "Month",
    "Payments",
    `Gross (${report.currency})`,
    "VAT",
    "Gateway fees",
    "Platform share",
    "Producer share",
    "Refunds due",
    "Refunded amount",
  ];
  const figures = (row: Omit<TurnoverMonth, "month">) => [
    row.payments,
    row.gross.toFixed(2),
    row.vat.toFixed(2),
    row.gatewayFees.toFixed(2),
    row.platformShare.toFixed(2),
    row.producerShare.toFixed(2),
    row.refunds.count,
    row.refunds.amount.toFixed(2),
  ];
  return toCsv(header, [
    ...report.months.map((month) => [month.month, ...figures(month)]),
    ["Total", ...figures(turnoverTotals(report.months))],
  ]);
}

/** The CSV's name: koncave-turnover-2026-01-to-2026-12.csv */
export function turnoverFilename(report: TurnoverReport): string {
  const first = report.months[0]?.month ?? "";
  const last = report.months.at(-1)?.month ?? "";
  return `koncave-turnover-${first}-to-${last}.csv`;
}
