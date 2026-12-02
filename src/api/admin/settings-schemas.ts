import { z } from "zod";

/*
 * The finance and compliance settings the console reads, checked against koncavecinema-api's
 * src/settings (dev, 211d337). The page draws every setting from this list, so a new key or
 * group shows without a change here.
 */

const common = {
  /** e.g. tax.vatRatePercent */
  key: z.string(),
  /** tax or pricing today; any other is shown under its own name */
  group: z.string(),
  label: z.string(),
  description: z.string(),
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
    unit: z.enum(["percent", "naira"]),
    min: z.number(),
    max: z.number(),
    /** Decimal places allowed; 0 for whole numbers */
    decimals: z.number(),
  }),
]);
export type Setting = z.infer<typeof settingSchema>;
export type NumberSetting = Extract<Setting, { type: "number" }>;
