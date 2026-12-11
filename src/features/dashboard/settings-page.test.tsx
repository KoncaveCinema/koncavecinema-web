import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { UserProfile } from "@/api/auth/auth-schemas";
import { useSession } from "@/features/auth/session";

import { SettingsPage } from "./settings-page";

/* Settings for an account made with Google: what needs a password, and how to set one. */

vi.mock("@/api/auth/auth-api", () => ({
  changePassword: vi.fn(),
  deleteAccount: vi.fn(),
  updateScreenAlias: vi.fn(),
  beginTwoFactorSetup: vi.fn(),
  enableTwoFactor: vi.fn(),
  disableTwoFactor: vi.fn(),
  getProfile: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/dashboard/settings",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => vi.clearAllMocks());

const member = (overrides: Partial<UserProfile>): UserProfile => ({
  id: "u1",
  email: "ada@gmail.com",
  publicScreenAlias: "Ada",
  isPhoneVerified: false,
  role: "VIEWER",
  emailVerified: true,
  twoFactorEnabled: true,
  hasPassword: true,
  googleLinked: false,
  createdAt: "2026-12-11T09:00:00.000Z",
  aliasChangeableAt: null,
  ...overrides,
});

function showAs(user: UserProfile) {
  useSession.setState({ status: "signed-in", user, signedOutByChoice: false });
  render(<SettingsPage />);
}

describe("settings without a password", () => {
  it("points to Forgot password instead of asking for one", async () => {
    showAs(member({ hasPassword: false, googleLinked: true }));
    expect(screen.getByText("Google connected")).toBeInTheDocument();
    expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete my account" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Forgot password" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Forgot password" })[0]).toHaveAttribute(
      "href",
      "/forgot-password",
    );

    await userEvent.setup().click(screen.getByRole("button", { name: "Turn off" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Turning it off asks for your password/)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("keeps the password forms for an account that has one", () => {
    showAs(member({ hasPassword: true, googleLinked: true }));
    expect(screen.getByLabelText("Current password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete my account" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Forgot password" })).not.toBeInTheDocument();
  });

  it("says how an account without Google signs in", () => {
    showAs(member({}));
    expect(screen.getByText("Email and password")).toBeInTheDocument();
  });
});
