import { z } from "zod";

/*
 * The finance and compliance settings the console reads, checked against koncavecinema-api's
 * src/settings (dev, 3b7be81). The page draws every setting from this list, so a new key or
 * group shows without a change here.
 */

const common = {
  /** e.g. tax.vatRatePercent */
  key: z.string(),
  /** tax, pricing, payouts, refunds, members or compliance; any other is shown under its name */
  group: z.string(),
  label: z.string(),
  description: z.string(),
  /** False while the value only records a policy for a feature still to come */
  inEffect: z.boolean(),
  /** Nobody has changed it yet */
  isDefault: z.boolean(),
  updatedAt: z.iso.datetime().nullable(),
  updatedBy: z.object({ email: z.string() }).nullable(),
};

export const settingSchema = z.discriminatedUnion("type", [
  z.object({
    ...common,
    type: z.literal("boolean"),
    value: z.boolean(),
    defaultValue: z.boolean(),
  }),
  z.object({
    ...common,
    type: z.literal("number"),
    value: z.number(),
    defaultValue: z.number(),
    /**
     * percent and naira, or a word in the plural (days, minutes, months, years, requests). Read
     * as any text, so a new unit shows as its word rather than failing the whole list
     */
    unit: z.string(),
    min: z.number(),
    max: z.number(),
    /** Decimal places allowed; 0 for whole numbers */
    decimals: z.number(),
  }),
  // Text, dates and choices are null until set, and may be cleared again
  z.object({
    ...common,
    type: z.literal("text"),
    value: z.string().nullable(),
    defaultValue: z.string().nullable(),
    maxLength: z.number(),
    format: z.literal("email").optional(),
  }),
  z.object({
    ...common,
    type: z.literal("date"),
    /** A Lagos day, YYYY-MM-DD */
    value: z.string().nullable(),
    defaultValue: z.string().nullable(),
    /** The super admins are emailed before the date passes */
    remind: z.boolean(),
  }),
  z.object({
    ...common,
    type: z.literal("choice"),
    value: z.string().nullable(),
    defaultValue: z.string().nullable(),
    options: z.array(z.object({ value: z.string(), label: z.string() })),
  }),
]);
export type Setting = z.infer<typeof settingSchema>;
export type SettingValue = Setting["value"];
export type NumberSetting = Extract<Setting, { type: "number" }>;
export type TextSetting = Extract<Setting, { type: "text" }>;

/** GET /admin/reports/turnover: gross ticket sales by Lagos month, and the last 12 months */
const turnoverMonthSchema = z.object({
  /** YYYY-MM */
  month: z.string(),
  payments: z.number(),
  gross: z.number(),
  vat: z.number(),
  gatewayFees: z.number(),
  platformShare: z.number(),
  producerShare: z.number(),
  /** Payments that became owed back this month */
  refunds: z.object({ count: z.number(), amount: z.number() }),
});

export const turnoverReportSchema = z.object({
  currency: z.string(),
  /** Oldest first, every month present */
  months: z.array(turnoverMonthSchema),
  last12Months: z.object({
    from: z.string(),
    to: z.string(),
    gross: z.number(),
    alertAt: z.number(),
    reachedAlert: z.boolean(),
    vatThreshold: z.number(),
  }),
});
export type TurnoverReport = z.infer<typeof turnoverReportSchema>;
export type TurnoverMonth = TurnoverReport["months"][number];
