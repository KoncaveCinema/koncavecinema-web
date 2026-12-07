import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  memberSupportPageSchema,
  memberSupportRequestSchema,
  staffSupportRequestSchema,
  supportCategoryInfoSchema,
} from "./support-schemas";

const at = "2026-12-04T10:00:00.000Z";

const memberRequest = {
  id: "r1",
  reference: "KS-7Q4M2P",
  category: "ROOMS",
  categoryLabel: "Halls, chat and suites",
  subject: "No one replies to me in the hall",
  status: "AWAITING_MEMBER",
  lastMessageAt: at,
  createdAt: at,
  resolvedAt: null,
  canReply: true,
  pass: {
    id: "t1",
    seatIdentifier: "PASS-000012",
    tier: "PUBLIC",
    status: "CONFIRMED",
    movieTitle: "Lagos After Dark",
    startTime: at,
  },
  paymentReference: null,
  targetShowtime: null,
  messages: [
    { id: "m1", from: "member", body: "Nobody answers in the chat.", createdAt: at },
    { id: "m2", from: "support", body: "We're looking into it.", createdAt: at },
  ],
};

const staffRequest = {
  ...memberRequest,
  member: { id: "u1", email: "ada@example.com", publicScreenAlias: "ada" },
  assignee: null,
  awaitingStaff: false,
  closedAt: null,
  memberContext: {
    id: "u1",
    email: "ada@example.com",
    publicScreenAlias: "ada",
    emailVerified: true,
    isPhoneVerified: false,
    twoFactorEnabled: false,
    chatShadowBan: { since: at, by: { id: "s1", email: "mod@koncave.com" } },
    createdAt: at,
  },
  pass: {
    ...memberRequest.pass,
    payments: [
      {
        id: "p1",
        reference: "KNV-315090C1-1796301578040",
        status: "SUCCESS",
        amount: 5000,
        currency: "NGN",
        refundState: null,
        createdAt: at,
      },
    ],
  },
  payment: null,
  targetShowtime: null,
  snapshot: { account: { twoFactorEnabled: false }, pass: { status: "CONFIRMED" } },
  messages: [
    { ...memberRequest.messages[0], internal: false, author: null },
    {
      id: "m3",
      from: "support",
      internal: true,
      author: { id: "s1", email: "mod@koncave.com" },
      body: "Shadow-banned last week for spam.",
      createdAt: at,
    },
  ],
};

describe("support request replies", () => {
  it("reads the categories and what each needs", () => {
    const categories = z.array(supportCategoryInfoSchema).parse([
      {
        value: "PASS_EXCHANGE",
        label: "Move to another showtime",
        hint: "Swap your pass.",
        pass: "required",
        payment: "none",
        targetShowtime: "optional",
      },
    ]);
    expect(categories[0]).toMatchObject({ pass: "required", targetShowtime: "optional" });
  });

  it("reads the member's request with its conversation, and a page of them", () => {
    const request = memberSupportRequestSchema.parse(memberRequest);
    expect(request.messages.map((message) => message.from)).toEqual(["member", "support"]);
    const page = memberSupportPageSchema.parse({
      items: [memberRequest],
      meta: {
        page: 1,
        pageSize: 20,
        total: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
        nextPage: null,
        previousPage: null,
      },
    });
    expect(page.items[0]?.reference).toBe("KS-7Q4M2P");
  });

  it("reads the staff view: notes, the shadow-ban, payments and the snapshot", () => {
    const request = staffSupportRequestSchema.parse(staffRequest);
    expect(request.messages[1]).toMatchObject({
      internal: true,
      author: { email: "mod@koncave.com" },
    });
    expect(request.memberContext.chatShadowBan?.by?.email).toBe("mod@koncave.com");
    expect(request.pass?.payments[0]?.amount).toBe(5000);
    expect(request.snapshot).toMatchObject({ pass: { status: "CONFIRMED" } });
    const plain = staffSupportRequestSchema.parse({
      ...staffRequest,
      memberContext: { ...staffRequest.memberContext, chatShadowBan: null },
      pass: null,
      snapshot: null,
    });
    expect(plain.memberContext.chatShadowBan).toBeNull();
  });
});
