import { z } from "zod";

import { pageSchema } from "../page-schema";

/*
 * Support requests, checked against koncavecinema-api's src/support (dev, b0bd18b): what members
 * ask and how staff answer. Only the fields the screens use.
 */

export const SUPPORT_CATEGORIES = [
  "PASS_REFUND",
  "PASS_EXCHANGE",
  "PAYMENT",
  "WATCHING",
  "ROOMS",
  "ACCOUNT",
  "REPORT",
  "PERSONAL_DATA",
  "OTHER",
] as const;
export const supportCategorySchema = z.enum(SUPPORT_CATEGORIES);
export type SupportCategory = z.infer<typeof supportCategorySchema>;

export const SUPPORT_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "AWAITING_MEMBER",
  "RESOLVED",
  "CLOSED",
] as const;
export const supportStatusSchema = z.enum(SUPPORT_STATUSES);
export type SupportStatus = z.infer<typeof supportStatusSchema>;

/** Whether a kind of request must, may or never links to a pass, a payment or a showtime */
const linkRuleSchema = z.enum(["required", "optional", "none"]);
export type LinkRule = z.infer<typeof linkRuleSchema>;

/** GET /support/categories: what members can ask about, and what each needs */
export const supportCategoryInfoSchema = z.object({
  value: supportCategorySchema,
  label: z.string(),
  hint: z.string(),
  pass: linkRuleSchema,
  payment: linkRuleSchema,
  /** The showtime a member would like to move to */
  targetShowtime: linkRuleSchema,
});
export type SupportCategoryInfo = z.infer<typeof supportCategoryInfoSchema>;

const listItem = {
  id: z.string(),
  /** KS-7Q4M2P */
  reference: z.string(),
  category: supportCategorySchema,
  categoryLabel: z.string(),
  subject: z.string(),
  status: supportStatusSchema,
  lastMessageAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
};

const passSchema = z.object({
  id: z.string(),
  seatIdentifier: z.string(),
  tier: z.string(),
  status: z.string(),
  movieTitle: z.string(),
  startTime: z.iso.datetime(),
});

const showtimeSchema = z.object({
  id: z.string(),
  movieTitle: z.string(),
  startTime: z.iso.datetime(),
});

const messageBody = {
  id: z.string(),
  from: z.enum(["member", "support"]),
  body: z.string(),
  createdAt: z.iso.datetime(),
};

/* The member's side */

export const memberSupportListItemSchema = z.object(listItem);
export type MemberSupportListItem = z.infer<typeof memberSupportListItemSchema>;
export const memberSupportPageSchema = pageSchema(memberSupportListItemSchema);

/** GET /support/requests/:id: the request and its conversation, oldest first */
export const memberSupportRequestSchema = z.object({
  ...listItem,
  resolvedAt: z.iso.datetime().nullable(),
  /** False once closed, or resolved for longer than the reopen period */
  canReply: z.boolean(),
  pass: passSchema.nullable(),
  paymentReference: z.string().nullable(),
  targetShowtime: showtimeSchema.nullable(),
  messages: z.array(z.object(messageBody)),
});
export type MemberSupportRequest = z.infer<typeof memberSupportRequestSchema>;

/* Staff */

const staffPersonSchema = z.object({ id: z.string(), email: z.string() });

const memberSummary = {
  id: z.string(),
  email: z.string(),
  publicScreenAlias: z.string().nullable(),
};

export const staffSupportListItemSchema = z.object({
  ...listItem,
  member: z.object(memberSummary),
  assignee: staffPersonSchema.nullable(),
  /** The last message is the member's */
  awaitingStaff: z.boolean(),
});
export type StaffSupportListItem = z.infer<typeof staffSupportListItemSchema>;
export const staffSupportPageSchema = pageSchema(staffSupportListItemSchema);

const paymentSchema = z.object({
  id: z.string(),
  reference: z.string(),
  status: z.string(),
  amount: z.number(),
  currency: z.string(),
  refundState: z.enum(["PENDING", "IN_PROGRESS", "DONE"]).nullable(),
  createdAt: z.iso.datetime(),
});
export type SupportPayment = z.infer<typeof paymentSchema>;

/** GET /admin/support/requests/:id: the request, staff notes and the member's account now */
export const staffSupportRequestSchema = z.object({
  ...staffSupportListItemSchema.shape,
  resolvedAt: z.iso.datetime().nullable(),
  closedAt: z.iso.datetime().nullable(),
  memberContext: z.object({
    ...memberSummary,
    emailVerified: z.boolean(),
    isPhoneVerified: z.boolean(),
    twoFactorEnabled: z.boolean(),
    /** Staff only: never shown or worded to the member */
    chatShadowBan: z
      .object({ since: z.iso.datetime(), by: staffPersonSchema.nullable() })
      .nullable(),
    createdAt: z.iso.datetime(),
  }),
  pass: passSchema.extend({ payments: z.array(paymentSchema) }).nullable(),
  payment: paymentSchema.nullable(),
  targetShowtime: showtimeSchema
    .extend({ basePrice: z.number(), cancelledAt: z.iso.datetime().nullable() })
    .nullable(),
  /** The account, pass and payment as they were when the member asked; shape not fixed */
  snapshot: z.record(z.string(), z.unknown()).nullable(),
  messages: z.array(
    z.object({
      ...messageBody,
      /** A staff-only note */
      internal: z.boolean(),
      author: staffPersonSchema.nullable(),
    }),
  ),
});
export type StaffSupportRequest = z.infer<typeof staffSupportRequestSchema>;
export type StaffSupportMessage = StaffSupportRequest["messages"][number];
