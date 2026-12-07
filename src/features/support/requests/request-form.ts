import { z } from "zod";

import { ErrorCode, type ApiError } from "@/api";

import type { NewSupportRequest } from "@/api/support/support-api";
import {
  supportCategorySchema,
  type LinkRule,
  type SupportCategoryInfo,
} from "@/api/support/support-schemas";

/*
 * The new request form's rules, mirroring the API's CreateSupportRequestDto. The pass, payment
 * and showtime fields come and go with the category (each "required", "optional" or "none").
 */

export const LINK_FIELDS = {
  pass: "ticketId",
  payment: "paymentReference",
  targetShowtime: "targetShowtimeId",
} as const;
export type LinkField = (typeof LINK_FIELDS)[keyof typeof LINK_FIELDS];

const MISSING: Record<LinkField, string> = {
  ticketId: "Choose the pass this is about.",
  paymentReference: "Enter the payment reference from your receipt.",
  targetShowtimeId: "Choose the showtime you'd like instead.",
};

const PAYMENT_REFERENCE = /^[A-Za-z0-9_-]{6,64}$/;

export const MESSAGE_MAX = 5000;

const baseSchema = z.object({
  category: supportCategorySchema,
  subject: z
    .string()
    .trim()
    .min(3, "Give a short subject (at least 3 characters).")
    .max(150, "Keep the subject to 150 characters.")
    .regex(/^[^\r\n]*$/, "Keep the subject on one line."),
  message: z
    .string()
    .trim()
    .min(10, "Tell us a little more (at least 10 characters).")
    .max(MESSAGE_MAX, `Keep it to ${MESSAGE_MAX.toLocaleString("en-GB")} characters.`),
  ticketId: z.string(),
  paymentReference: z.string().trim(),
  targetShowtimeId: z.string(),
});
export type RequestValues = z.infer<typeof baseSchema>;
export type RequestInput = z.input<typeof baseSchema>;

export const EMPTY_REQUEST: Omit<RequestInput, "category"> & {
  category?: RequestInput["category"];
} = { subject: "", message: "", ticketId: "", paymentReference: "", targetShowtimeId: "" };

/** How a category treats each link; "none" for a category the list doesn't have */
export function linkRules(
  categories: readonly SupportCategoryInfo[],
  category: string | undefined,
): Record<LinkField, LinkRule> {
  const info = categories.find((item) => item.value === category);
  return {
    ticketId: info?.pass ?? "none",
    paymentReference: info?.payment ?? "none",
    targetShowtimeId: info?.targetShowtime ?? "none",
  };
}

/** The form's schema for these categories: each required link checked before sending */
export function requestSchema(categories: readonly SupportCategoryInfo[]) {
  return baseSchema.superRefine((values, context) => {
    const rules = linkRules(categories, values.category);
    for (const field of Object.values(LINK_FIELDS)) {
      if (rules[field] === "required" && !values[field]) {
        context.addIssue({ code: "custom", path: [field], message: MISSING[field] });
      }
    }
    if (
      rules.paymentReference !== "none" &&
      values.paymentReference &&
      !PAYMENT_REFERENCE.test(values.paymentReference)
    ) {
      context.addIssue({
        code: "custom",
        path: ["paymentReference"],
        message: "Enter the reference as it appears on your receipt, e.g. KNV-315090C1-17963.",
      });
    }
  });
}

/** What the API takes: only the links this category accepts, and none left empty */
export function requestBody(
  values: RequestValues,
  categories: readonly SupportCategoryInfo[],
): NewSupportRequest {
  const rules = linkRules(categories, values.category);
  const link = (field: LinkField) =>
    rules[field] !== "none" && values[field] ? values[field] : undefined;
  return {
    category: values.category,
    subject: values.subject,
    message: values.message,
    ticketId: link("ticketId"),
    paymentReference: link("paymentReference"),
    targetShowtimeId: link("targetShowtimeId"),
  };
}

/**
 * Where a refusal belongs: under a link field (`field`), or above the button (`message`). The
 * API's own wording where it explains best.
 */
export function requestFailure(error: ApiError): { field?: LinkField; message: string } {
  if (error.is(ErrorCode.SUPPORT_LINK_NOT_FOUND)) {
    const field = error.details.field;
    const known = Object.values(LINK_FIELDS).find((name) => name === field);
    return { field: known, message: error.message };
  }
  if (error.is(ErrorCode.SUPPORT_REQUEST_LIMIT)) {
    const max = typeof error.details.max === "number" ? error.details.max : null;
    const count = max === null ? "the most" : max === 1 ? "1" : String(max);
    return {
      message: `You have ${count} open ${max === 1 ? "request" : "requests"}. Reply to one of them, or wait until one is resolved.`,
    };
  }
  if (error.is(ErrorCode.RATE_LIMITED)) {
    return {
      message:
        "You've sent several requests this hour. Try again later, or add to one that's open.",
    };
  }
  if (error.is(ErrorCode.VALIDATION_FAILED)) return { message: error.messages.join(" ") };
  // SUPPORT_DETAILS_REQUIRED and anything else: the API's message says what's wrong
  return { message: error.message };
}
