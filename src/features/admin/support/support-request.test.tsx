import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { StaffSupportRequest } from "@/api/support/support-schemas";

import { Composer, Conversation, ShadowBanNotice } from "./request-page";

const write = vi.fn();
vi.mock(import("@/api/support/support-api"), async (original) => ({
  ...(await original()),
  useWriteSupportMessage: () => ({ mutateAsync: write, isPending: false }) as never,
}));
const lift = vi.fn();
vi.mock(import("@/api/admin/members-api"), async (original) => ({
  ...(await original()),
  useLiftShadowBan: () => ({ mutateAsync: lift }) as never,
}));

afterEach(() => vi.clearAllMocks());

const at = "2026-12-04T10:00:00.000Z";
const request: StaffSupportRequest = {
  id: "r1",
  reference: "KS-7Q4M2P",
  category: "ROOMS",
  categoryLabel: "Halls, chat and suites",
  subject: "No one replies to me in the hall",
  status: "OPEN",
  lastMessageAt: at,
  createdAt: at,
  member: { id: "u1", email: "ada@example.com", publicScreenAlias: "ada" },
  assignee: null,
  awaitingStaff: true,
  resolvedAt: null,
  closedAt: null,
  memberContext: {
    id: "u1",
    email: "ada@example.com",
    publicScreenAlias: "ada",
    emailVerified: true,
    isPhoneVerified: true,
    twoFactorEnabled: false,
    chatShadowBan: { since: at, by: { id: "s1", email: "mod@koncave.com" } },
    createdAt: at,
  },
  pass: null,
  payment: null,
  targetShowtime: null,
  snapshot: null,
  messages: [
    {
      id: "m1",
      from: "member",
      internal: false,
      author: null,
      body: "Nobody answers.",
      createdAt: at,
    },
    {
      id: "m2",
      from: "support",
      internal: true,
      author: { id: "s1", email: "mod@koncave.com" },
      body: "Shadow-banned for spam last week.",
      createdAt: at,
    },
  ],
};

describe("a support request in the studio", () => {
  it("marks staff notes as staff only", () => {
    render(<Conversation request={request} />);
    const note = screen.getByText("Shadow-banned for spam last week.").closest("article")!;
    expect(within(note).getByText("Staff only")).toBeInTheDocument();
    const fromMember = screen.getByText("Nobody answers.").closest("article")!;
    expect(within(fromMember).queryByText("Staff only")).not.toBeInTheDocument();
    expect(within(fromMember).getByText("ada")).toBeInTheDocument();
  });

  it("shows the shadow-ban to staff and lifts it", async () => {
    const user = userEvent.setup();
    render(<ShadowBanNotice request={request} />);
    expect(screen.getByText("Shadow-banned from room chat")).toBeInTheDocument();
    expect(screen.getByText(/by mod@koncave.com/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Lift shadow-ban" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Lift shadow-ban" }),
    );
    expect(lift).toHaveBeenCalledWith("u1");
  });

  it("shows nothing when the member isn't shadow-banned", () => {
    const { container } = render(
      <ShadowBanNotice
        request={{ ...request, memberContext: { ...request.memberContext, chatShadowBan: null } }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("sends a reply to the member, or a note that isn't", async () => {
    const user = userEvent.setup();
    render(<Composer request={request} />);
    await user.type(screen.getByLabelText("Reply to the member"), "Looking into it now.");
    await user.click(screen.getByRole("button", { name: "Send reply" }));
    expect(write).toHaveBeenCalledWith({ id: "r1", body: "Looking into it now.", internal: false });

    await user.click(screen.getByRole("button", { name: "Staff note" }));
    await user.type(screen.getByLabelText("Staff note"), "Lifting the ban after this.");
    await user.click(screen.getByRole("button", { name: "Add note" }));
    expect(write).toHaveBeenLastCalledWith({
      id: "r1",
      body: "Lifting the ban after this.",
      internal: true,
    });
  });

  it("takes only notes once a request is closed", () => {
    render(<Composer request={{ ...request, status: "CLOSED" }} />);
    expect(screen.getByRole("button", { name: "Reply to member" })).toBeDisabled();
    expect(screen.getByLabelText("Staff note")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add note" })).toBeInTheDocument();
  });
});
