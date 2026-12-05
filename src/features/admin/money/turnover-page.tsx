"use client";

import { cn } from "cn";
import { ChartLine, Download, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { parseAsNumberLiteral, useQueryState } from "nuqs";

import { PageHeader } from "@/components/console/page-header";
import { Panel } from "@/components/console/panel";
import { EmptyState, ErrorState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { downloadFile } from "@/lib/download";
import { formatLagosDate, formatMoney } from "@/lib/format";

import type { TurnoverMonth, TurnoverReport } from "@/api/admin/settings-schemas";
import { useTurnover } from "@/api/admin/settings-api";
import { useSuperAdminSignedIn } from "../require-staff";
import {
  TURNOVER_RANGES,
  compactNaira,
  monthLabel,
  thresholdScale,
  turnoverCsv,
  turnoverFilename,
  turnoverTotals,
} from "./turnover";

const percent = (share: number) => `${(share * 100).toFixed(2)}%`;
const day = (value: string) => formatLagosDate(`${value}T12:00:00+01:00`);

/** Gross sales over the last 12 months on a bar to the VAT threshold, with the alert marked */
function Threshold({ last12Months: year, currency }: TurnoverReport) {
  const scale = thresholdScale(year);
  return (
    <Panel
      title="Last 12 months"
      description={`${day(year.from)} to ${day(year.to)}. Gross ticket sales kept, against the ${compactNaira(year.vatThreshold)} VAT registration threshold.`}
    >
      <p className="font-display text-4xl leading-none font-black tracking-tight tabular-nums">
        {formatMoney(year.gross, currency)}
      </p>

      <div className="mt-8">
        <div
          role="meter"
          aria-label="Gross sales against the VAT threshold"
          aria-valuemin={0}
          aria-valuemax={year.vatThreshold}
          aria-valuenow={Math.min(year.gross, year.vatThreshold)}
          aria-valuetext={`${formatMoney(year.gross, currency)} of ${formatMoney(year.vatThreshold, currency)}`}
          className="relative h-3 rounded-full bg-white/8"
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width]",
              year.reachedAlert ? "bg-gold" : "bg-brand",
            )}
            style={{ width: percent(scale.gross) }}
          />
          {/* The alert and the threshold, as ticks across the bar */}
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -bottom-1.5 w-0.5 -translate-x-1/2 rounded-full bg-white/70"
            style={{ left: percent(scale.alert) }}
          />
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -bottom-1.5 w-0.5 -translate-x-1/2 rounded-full bg-white"
            style={{ left: percent(scale.threshold) }}
          />
        </div>
        {/* A legend rather than labels under the ticks, which would collide on a phone */}
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-white/60">
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-white/70" />
            Turnover alert
            <span className="text-white/90 tabular-nums">{compactNaira(year.alertAt)}</span>
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-white" />
            VAT threshold
            <span className="text-white/90 tabular-nums">{compactNaira(year.vatThreshold)}</span>
          </li>
        </ul>
      </div>

      {year.reachedAlert ? (
        <p className="mt-6 flex gap-2 rounded-xl border border-gold/30 bg-gold/10 p-4 text-sm">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold" />
          <span>
            <strong>Turnover alert reached.</strong> Plan VAT registration before sales pass{" "}
            {formatMoney(year.vatThreshold, currency)}, then turn on Charge VAT.
          </span>
        </p>
      ) : (
        <p className="mt-6 text-sm text-white/60">
          {formatMoney(Math.max(year.alertAt - year.gross, 0), currency)} to go before the alert.
        </p>
      )}
      <p className="mt-3 text-xs text-white/45">
        The alert amount is set under{" "}
        <Link href="/admin/settings#group-tax" className="underline underline-offset-4">
          Finance › Tax
        </Link>
        .
      </p>
    </Panel>
  );
}

/** Gross sales per month as bars, each with its figures on hover or focus */
function MonthBars({ months, currency }: { months: TurnoverMonth[]; currency: string }) {
  const top = Math.max(...months.map((month) => month.gross)) || 1;
  // Every month's name fits up to 12; beyond that, every third
  const labelEvery = months.length > 12 ? 3 : 1;
  return (
    <div
      role="img"
      aria-label="Gross sales by month; the table below has every figure"
      className="flex h-56 items-end gap-0.5"
    >
      {months.map((month, index) => (
        <div
          key={month.month}
          // Focusable so the figures can be read without a mouse
          tabIndex={0}
          className="group relative flex h-full min-w-0 flex-1 flex-col justify-end outline-none"
        >
          <div
            className="min-h-px rounded-t-lg bg-brand transition-opacity group-hover:opacity-80 group-focus-visible:opacity-80"
            style={{ height: percent(month.gross / top) }}
          />
          <span
            className={cn(
              "mt-2 h-4 truncate text-center text-[0.65rem] text-white/45",
              index % labelEvery !== 0 && "invisible",
            )}
          >
            {monthLabel(month.month).split(" ")[0]}
          </span>
          <span
            role="tooltip"
            className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden w-max -translate-x-1/2 rounded-lg border border-white/10 bg-surface-1 px-3 py-2 text-xs shadow-lg group-hover:block group-focus-visible:block"
          >
            <span className="block font-semibold">{monthLabel(month.month)}</span>
            <span className="block tabular-nums">{formatMoney(month.gross, currency)} gross</span>
            <span className="block text-white/55 tabular-nums">
              {month.payments} {month.payments === 1 ? "payment" : "payments"}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Every month's figures, newest first, with the total */
function MonthTable({ months, currency }: { months: TurnoverMonth[]; currency: string }) {
  const totals = turnoverTotals(months);
  const money = (amount: number) => formatMoney(amount, currency);
  const wide = "hidden md:table-cell";
  const refunds = (row: TurnoverMonth["refunds"]) =>
    row.count === 0 ? "None" : `${row.count} · ${money(row.amount)}`;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Month</TableHead>
          <TableHead className={cn(wide, "text-right")}>Payments</TableHead>
          <TableHead className="text-right">Gross</TableHead>
          <TableHead className={cn(wide, "text-right")}>VAT</TableHead>
          <TableHead className={cn(wide, "text-right")}>Gateway fees</TableHead>
          <TableHead className={cn(wide, "text-right")}>Platform</TableHead>
          <TableHead className={cn(wide, "text-right")}>Producer</TableHead>
          <TableHead className="text-right">Refunds</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {[...months].reverse().map((month) => (
          <TableRow key={month.month}>
            <TableCell className="font-medium">{monthLabel(month.month)}</TableCell>
            <TableCell className={cn(wide, "text-right tabular-nums")}>{month.payments}</TableCell>
            <TableCell className="text-right tabular-nums">{money(month.gross)}</TableCell>
            <TableCell className={cn(wide, "text-right tabular-nums")}>
              {money(month.vat)}
            </TableCell>
            <TableCell className={cn(wide, "text-right tabular-nums")}>
              {money(month.gatewayFees)}
            </TableCell>
            <TableCell className={cn(wide, "text-right tabular-nums")}>
              {money(month.platformShare)}
            </TableCell>
            <TableCell className={cn(wide, "text-right tabular-nums")}>
              {money(month.producerShare)}
            </TableCell>
            <TableCell className="text-right text-white/70 tabular-nums">
              {refunds(month.refunds)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell className="font-semibold">Total</TableCell>
          <TableCell className={cn(wide, "text-right tabular-nums")}>{totals.payments}</TableCell>
          <TableCell className="text-right font-semibold tabular-nums">
            {money(totals.gross)}
          </TableCell>
          <TableCell className={cn(wide, "text-right tabular-nums")}>{money(totals.vat)}</TableCell>
          <TableCell className={cn(wide, "text-right tabular-nums")}>
            {money(totals.gatewayFees)}
          </TableCell>
          <TableCell className={cn(wide, "text-right tabular-nums")}>
            {money(totals.platformShare)}
          </TableCell>
          <TableCell className={cn(wide, "text-right tabular-nums")}>
            {money(totals.producerShare)}
          </TableCell>
          <TableCell className="text-right tabular-nums">{refunds(totals.refunds)}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}

/**
 * /admin/turnover: gross ticket sales by Lagos month, and the last 12 months against the turnover
 * alert and the VAT registration threshold, with a CSV for the accountants. Super admin only.
 */
export function TurnoverPage() {
  const [months, setMonths] = useQueryState(
    "months",
    parseAsNumberLiteral(TURNOVER_RANGES).withDefault(12),
  );
  const report = useTurnover(months, useSuperAdminSignedIn());
  const data = report.data;
  const empty = data?.months.every((month) => month.payments === 0 && month.refunds.count === 0);

  return (
    <>
      <PageHeader
        eyebrow="Super admin"
        title="Turnover"
        description="Gross ticket sales kept, by Lagos month. Refunds count in the month they became due."
        actions={
          <Button
            variant="outline"
            disabled={!data || report.isPlaceholderData}
            onClick={() =>
              data &&
              downloadFile(turnoverCsv(data), "text/csv;charset=utf-8", turnoverFilename(data))
            }
          >
            <Download data-icon="inline-start" />
            Download CSV
          </Button>
        }
      />

      {!data ? (
        report.isError ? (
          <ErrorState title="The report couldn't load" onRetry={() => void report.refetch()} />
        ) : (
          <div aria-busy="true" aria-label="Loading" className="space-y-8">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-96 rounded-2xl" />
          </div>
        )
      ) : (
        <div className="space-y-8">
          <Threshold {...data} />

          <Panel
            title="By month"
            actions={
              <div className="flex gap-2" role="group" aria-label="Months shown">
                {TURNOVER_RANGES.map((range) => (
                  <button
                    key={range}
                    type="button"
                    aria-pressed={months === range}
                    onClick={() => void setMonths(range)}
                    className={cn(
                      "h-9 rounded-full border px-3.5 text-sm transition-colors",
                      months === range
                        ? "border-brand/50 bg-brand/15 text-foreground"
                        : "border-white/10 text-white/60 hover:border-white/25 hover:text-foreground",
                    )}
                  >
                    {range} months
                  </button>
                ))}
              </div>
            }
          >
            {empty ? (
              <EmptyState
                icon={ChartLine}
                title="No sales in these months"
                hint="Try a longer range."
              />
            ) : (
              <div
                className={cn("space-y-8", report.isPlaceholderData && "opacity-60")}
                aria-busy={report.isPlaceholderData || undefined}
              >
                <MonthBars months={data.months} currency={data.currency} />
                <MonthTable months={data.months} currency={data.currency} />
              </div>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
