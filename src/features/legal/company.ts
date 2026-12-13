import { SUPPORT_EMAIL } from "@/features/support/content";

/*
 * The company details and business choices the privacy policy, refund policy and terms quote.
 * Each is used everywhere it appears in the three documents, so a change is one edit here.
 * A value left null is not yet known: the sentence that would quote it is left out rather than
 * published with a gap. The complaints address and the data protection officer come from the
 * compliance register instead (see contacts.tsx).
 */
export const COMPANY = {
  /** The registered company name */
  legalName: "Koncave Cinema Nig Limited",
  /** The CAC registration number, without "RC" */
  rcNumber: null as string | null,
  registeredAddress: null as string | null,
  /** The Nigeria Data Protection Commission registration number */
  ndpcNumber: null as string | null,
  supportEmail: SUPPORT_EMAIL,
  /** How long we take to answer a request about personal data */
  dataRequestReplyDays: 30,
  /** Whose courts decide a dispute */
  courts: "Lagos State",
};

export const REFUNDS = {
  /** How long before the start a member can still ask for a refund or a move */
  cutoffMinutes: 30,
  /** What a member who can't make it gets back: the full price, or the price less the fee */
  amount: "less-fee" as "full" | "less-fee",
  /** Moving to another screening: only at the same or a lower price, or paying any difference */
  move: "same-or-lower" as "same-or-lower" | "pay-difference",
};

/*
 * The kinds of provider that handle data for us, and where. The NDPA asks for recipients or
 * categories of recipients, so the policy names the kind, not the company; the companies are
 * given to anyone who asks.
 */
export const PROVIDERS = [
  { purpose: "Payments and refunds", where: "Nigeria" },
  { purpose: "Hosting our website", where: "European Union" },
  { purpose: "Hosting our servers, database and session data", where: "European Union" },
  { purpose: "Voice in private suites", where: "European Union" },
  { purpose: "Error monitoring", where: "European Union" },
  { purpose: "Video streaming and film posters", where: "United States" },
  { purpose: "Sending our emails", where: "United States" },
  { purpose: "Encrypted weekly database backups, kept for 30 days", where: "United States" },
];
