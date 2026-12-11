import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, ErrorCode } from "@/api";
import type { MemberSupportRequest, SupportCategoryInfo } from "@/api/support/support-schemas";

import { RequestForm } from "./new-request-page";
import { Conversation, Reply } from "./support-request-page";

// The test browser lacks what the radio cards measure with
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}));

const createRequest = vi.fn();
const reply = vi.fn();
vi.mock(import("@/api/support/support-api"), async (original) => ({
  ...(await original()),
  // Only what the pages use of each mutation
  useCreateSupportRequest: () => ({ mutateAsync: createRequest }) as never,
  useReplyToSupportRequest: () => ({ mutateAsync: reply, isPending: false }) as never,
}));
vi.mock(import("@/api/tickets/tickets-api"), async (original) => ({
  ...(await original()),
  useGetMyTickets: () => ({ isPending: false, data: { items: [] } }) as never,
}));
vi.mock(import("@/api/showtimes/showtimes-api"), async (original) => ({
  ...(await original()),
  useOpenShowtimes: () => ({ isPending: false, data: [] }) as never,
}));

afterEach(() => vi.clearAllMocks());

const categories: SupportCategoryInfo[] = [
  {
    value: "PASS_EXCHANGE",
    label: "Move to another showtime",
    hint: "Swap your pass.",
    pass: "required",
    payment: "none",
    targetShowtime: "optional",
  },
  {
    value: "PAYMENT",
    label: "Payment problem",
    hint: "Charged with no pass.",
    pass: "none",
    payment: "required",
    targetShowtime: "none",
  },
];

const at = "2026-12-04T10:00:00.000Z";
const request: MemberSupportRequest = {
  id: "r1",
  reference: "KS-7Q4M2P",
  category: "PAYMENT",
  categoryLabel: "Payment problem",
  subject: "Charged twice",
  status: "AWAITING_MEMBER",
  lastMessageAt: at,
  createdAt: at,
  resolvedAt: null,
  canReply: true,
  pass: null,
  paymentReference: "KNV-315090C1-17963",
  targetShowtime: null,
  messages: [
    { id: "m1", from: "member", body: "I was charged twice.", createdAt: at },
    { id: "m2", from: "support", body: "Which card?", createdAt: at },
  ],
};

describe("asking support", () => {
  it("shows the pass, payment and showtime fields the category takes", async () => {
    const user = userEvent.setup();
    render(<RequestForm categories={categories} />);
    expect(screen.queryByLabelText("Subject")).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: /Move to another showtime/ }));
    expect(screen.getByText("The pass")).toBeInTheDocument();
    expect(screen.getByText(/The showtime you.d like instead/)).toHaveTextContent("(optional)");
    expect(screen.queryByLabelText(/Payment reference/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: /Payment problem/ }));
    expect(screen.queryByText("The pass")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Payment reference/)).toBeInTheDocument();
  });

  it("puts a payment the API can't find under its field", async () => {
    createRequest.mockRejectedValue(
      new ApiError({
        status: 404,
        code: ErrorCode.SUPPORT_LINK_NOT_FOUND,
        messages: ["That payment is not on your account."],
        details: { field: "paymentReference" },
      }),
    );
    const user = userEvent.setup();
    render(<RequestForm categories={categories} />);
    await user.click(screen.getByRole("radio", { name: /Payment problem/ }));
    await user.type(screen.getByLabelText(/Payment reference/), "KNV-315090C1-17963");
    await user.type(screen.getByLabelText("Subject"), "Charged twice");
    await user.type(screen.getByLabelText("Message"), "Two charges for one pass on Friday.");
    await user.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("That payment is not on your account.")).toBeInTheDocument();
    expect(createRequest).toHaveBeenCalledWith(
      expect.objectContaining({ category: "PAYMENT", paymentReference: "KNV-315090C1-17963" }),
    );
    expect(push).not.toHaveBeenCalled();
  });
});

describe("a member's request", () => {
  it("names support as Koncave support, and the member as You", () => {
    render(<Conversation request={request} />);
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.getByText("Koncave support")).toBeInTheDocument();
  });

  it("takes a reply while it can, and offers a new request once it can't", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Reply request={request} />);
    await user.type(screen.getByLabelText("Your reply"), "A Visa ending 4242.");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(reply).toHaveBeenCalledWith({ id: "r1", body: "A Visa ending 4242." });

    rerender(<Reply request={{ ...request, status: "CLOSED", canReply: false }} />);
    expect(screen.queryByLabelText("Your reply")).not.toBeInTheDocument();
    expect(screen.getByText(/Start a new request/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /New request/ })).toHaveAttribute(
      "href",
      "/support/new",
    );
  });
});
