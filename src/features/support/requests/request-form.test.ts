import { describe, expect, it } from "vitest";

import { ApiError, ErrorCode } from "@/api";
import type { SupportCategoryInfo } from "@/api/support/support-schemas";

import { linkRules, requestBody, requestFailure, requestSchema } from "./request-form";

const categories: SupportCategoryInfo[] = [
  {
    value: "PASS_EXCHANGE",
    label: "Move to another showtime",
    hint: "…",
    pass: "required",
    payment: "none",
    targetShowtime: "optional",
  },
  {
    value: "PAYMENT",
    label: "Payment problem",
    hint: "…",
    pass: "none",
    payment: "required",
    targetShowtime: "none",
  },
  {
    value: "OTHER",
    label: "Something else",
    hint: "…",
    pass: "none",
    payment: "none",
    targetShowtime: "none",
  },
];

const base = {
  subject: "Can I move my pass?",
  message: "I can't make Friday any more.",
  ticketId: "",
  paymentReference: "",
  targetShowtimeId: "",
};

describe("new support request", () => {
  it("follows the category: each link required, optional or not asked for", () => {
    expect(linkRules(categories, "PASS_EXCHANGE")).toEqual({
      ticketId: "required",
      paymentReference: "none",
      targetShowtimeId: "optional",
    });
    expect(linkRules(categories, undefined).ticketId).toBe("none");
  });

  it("asks for a required link before sending, and checks the payment reference", () => {
    const schema = requestSchema(categories);
    const missing = schema.safeParse({ ...base, category: "PASS_EXCHANGE" });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]).toMatchObject({
      path: ["ticketId"],
      message: "Choose the pass this is about.",
    });
    expect(schema.safeParse({ ...base, category: "PASS_EXCHANGE", ticketId: "t1" }).success).toBe(
      true,
    );
    const badReference = schema.safeParse({ ...base, category: "PAYMENT", paymentReference: "x!" });
    expect(badReference.error?.issues[0]?.path).toEqual(["paymentReference"]);
    expect(
      schema.safeParse({ ...base, category: "PAYMENT", paymentReference: "KNV-315090C1-17963" })
        .success,
    ).toBe(true);
    const twoLines = schema.safeParse({ ...base, category: "OTHER", subject: "One\nTwo" });
    expect(twoLines.error?.issues[0]?.message).toMatch(/one line/);
  });

  it("sends only the links the category takes, and none left empty", () => {
    const values = {
      ...base,
      category: "OTHER" as const,
      ticketId: "t1",
      paymentReference: "KNV-1234567",
    };
    expect(requestBody(values, categories)).toEqual({
      category: "OTHER",
      subject: base.subject,
      message: base.message,
      ticketId: undefined,
      paymentReference: undefined,
      targetShowtimeId: undefined,
    });
    expect(
      requestBody({ ...base, category: "PASS_EXCHANGE", ticketId: "t1" }, categories),
    ).toMatchObject({ ticketId: "t1", targetShowtimeId: undefined });
  });

  it("puts a link the API can't find under its field, and explains the limits", () => {
    const notFound = new ApiError({
      status: 404,
      code: ErrorCode.SUPPORT_LINK_NOT_FOUND,
      messages: ["That showtime is not open for booking."],
      details: { field: "targetShowtimeId" },
    });
    expect(requestFailure(notFound)).toEqual({
      field: "targetShowtimeId",
      message: "That showtime is not open for booking.",
    });
    const limit = new ApiError({
      status: 409,
      code: ErrorCode.SUPPORT_REQUEST_LIMIT,
      messages: ["Too many open requests."],
      details: { max: 3 },
    });
    expect(requestFailure(limit).message).toMatch(/^You have 3 open requests\./);
    const tooMany = new ApiError({ status: 429, code: ErrorCode.RATE_LIMITED, messages: ["…"] });
    expect(requestFailure(tooMany).message).toMatch(/several requests this hour/);
  });
});
