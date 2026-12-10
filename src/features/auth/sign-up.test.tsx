import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, ErrorCode } from "@/api";
import { register } from "@/api/auth/auth-api";
import { TERMS_VERSION } from "@/features/legal/documents";

import { RegisterForm, registerFailure } from "./auth-forms";

// The test browser lacks what the tick boxes measure with
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

vi.mock("@/api/auth/auth-api", () => ({
  signIn: vi.fn(),
  register: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
}));

const replace = vi.fn();
const router = { replace, prefetch: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/register",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => vi.clearAllMocks());

async function fillIn(minimumAge: number | null) {
  const user = userEvent.setup();
  render(
    <NuqsTestingAdapter>
      <RegisterForm minimumAge={minimumAge} />
    </NuqsTestingAdapter>,
  );
  await user.type(screen.getByLabelText("Email"), "ada@example.com");
  await user.type(screen.getByLabelText("Password"), "Str0ng!Passw0rd");
  await user.click(screen.getByRole("checkbox", { name: /I agree to the/ }));
  return user;
}

describe("signing up", () => {
  it("asks for the minimum age the API sets, and sends it once ticked", async () => {
    const user = await fillIn(21);
    const submit = screen.getByRole("button", { name: /Create account/ });
    expect(submit).toBeDisabled();

    await user.click(screen.getByRole("checkbox", { name: "I confirm I am 21 or older." }));
    expect(submit).toBeEnabled();
    await user.click(submit);
    expect(register).toHaveBeenCalledWith({
      email: "ada@example.com",
      password: "Str0ng!Passw0rd",
      acceptedTermsVersion: TERMS_VERSION,
      confirmedMinimumAge: 21,
    });
  });

  it("can't send while the minimum age can't be read", async () => {
    await fillIn(null);
    expect(screen.queryByRole("checkbox", { name: /or older/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Sign-up isn.t available just now/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Create account/ })).toBeDisabled();
  });

  it("names the age when the API asks for an older one", () => {
    const refusal = new ApiError({
      status: 400,
      code: ErrorCode.AGE_CONFIRMATION_REQUIRED,
      messages: ["You must confirm you are at least 21 to create an account."],
      details: { minimumAge: 21 },
    });
    expect(registerFailure(refusal)).toBe("You must be 21 or older to create an account.");
  });
});
