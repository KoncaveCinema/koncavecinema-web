import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, ErrorCode } from "@/api";
import type { UserProfile } from "@/api/auth/auth-schemas";
import { finishGoogleSignUp, signInWithGoogle } from "@/api/auth/auth-api";
import { TERMS_VERSION } from "@/features/legal/documents";

import { RegisterForm, SignInForm } from "./auth-forms";
import { googleFailure } from "./google-sign-in";
import { useSession } from "./session";

/*
 * Signing in and up with Google, as a person goes through it. Google's script is a stand-in whose
 * popup answers at once: with a code, closed, or blocked.
 */

// The test browser lacks what the tick boxes measure with
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

vi.mock("@/env", () => ({
  env: {
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: "client.apps.googleusercontent.com",
    NEXT_PUBLIC_APP_URL: "http://localhost:8000",
    NEXT_PUBLIC_API_URL: "http://localhost:4000/api",
  },
}));

// The script is "loaded" as soon as the button mounts
vi.mock("next/script", () => ({
  default: function Script({ onReady }: { onReady?: () => void }) {
    useEffect(() => onReady?.(), [onReady]);
    return null;
  },
}));

vi.mock("@/api/auth/auth-api", () => ({
  signIn: vi.fn(),
  signInWithCode: vi.fn(),
  signInWithGoogle: vi.fn(),
  finishGoogleSignUp: vi.fn(),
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

type Popup = { code: string } | { closed: true } | { blocked: true };
/** What Google's popup does when the button is pressed */
let popup: Popup;
const initCodeClient = vi.fn();
beforeEach(() => {
  popup = { code: "4/code" };
  // Clearing keeps queued replies; a reset drops what one test left for the next
  vi.mocked(signInWithGoogle).mockReset();
  vi.mocked(finishGoogleSignUp).mockReset();
  initCodeClient.mockImplementation(
    (config: {
      callback: (response: { code?: string }) => void;
      error_callback: (error: { type: string }) => void;
    }) => ({
      requestCode: () => {
        if ("code" in popup) config.callback({ code: popup.code });
        else {
          config.error_callback({
            type: "closed" in popup ? "popup_closed" : "popup_failed_to_open",
          });
        }
      },
    }),
  );
  window.google = {
    accounts: { oauth2: { initCodeClient } },
    // Only the sign-in part of Google's globals
  } as unknown as typeof window.google;
  useSession.setState({ status: "signed-out", user: null, signedOutByChoice: false });
});
afterEach(() => vi.clearAllMocks());

const member: UserProfile = {
  id: "u1",
  email: "ada@gmail.com",
  publicScreenAlias: null,
  isPhoneVerified: false,
  role: "VIEWER",
  emailVerified: true,
  twoFactorEnabled: false,
  hasPassword: false,
  googleLinked: true,
  createdAt: "2026-12-11T09:00:00.000Z",
  aliasChangeableAt: null,
};

const refusal = (code: string, status = 400, details: Record<string, unknown> = {}) =>
  new ApiError({ status, code, messages: [code], details });

const detailsRequired = (minimumAge = 21, signUpToken = "token-1") =>
  refusal(ErrorCode.GOOGLE_SIGNUP_DETAILS_REQUIRED, 400, {
    email: "ada@gmail.com",
    minimumAge,
    signUpToken,
  });

function show(form: ReactNode) {
  render(<NuqsTestingAdapter hasMemory>{form}</NuqsTestingAdapter>);
}

/** Press our Google button once Google's script is ready */
async function chooseGoogle(
  user: ReturnType<typeof userEvent.setup>,
  name: string | RegExp = /with Google/,
) {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
}

describe("Google sign-up", () => {
  it("asks a new member for the terms and the API's age, then signs them in", async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithGoogle).mockRejectedValueOnce(detailsRequired(21));
    vi.mocked(finishGoogleSignUp).mockResolvedValueOnce({ signedIn: true, user: member });
    show(<RegisterForm minimumAge={18} />);

    await chooseGoogle(user, "Sign up with Google");
    expect(initCodeClient).toHaveBeenCalledWith(
      expect.objectContaining({ scope: "openid email", ux_mode: "popup" }),
    );
    expect(signInWithGoogle).toHaveBeenCalledWith("4/code");
    expect(await screen.findByRole("heading", { name: "Finish signing up" })).toBeInTheDocument();
    expect(screen.getByText("ada@gmail.com")).toBeInTheDocument();
    const create = screen.getByRole("button", { name: /Create account/ });
    expect(create).toBeDisabled();

    await user.click(screen.getByRole("checkbox", { name: /I agree to the/ }));
    await user.click(screen.getByRole("checkbox", { name: "I confirm I am 21 or older." }));
    await user.click(create);

    // The token goes back, never the code
    expect(finishGoogleSignUp).toHaveBeenCalledWith("token-1", {
      acceptedTermsVersion: TERMS_VERSION,
      confirmedMinimumAge: 21,
    });
    expect(signInWithGoogle).toHaveBeenCalledOnce();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/movies"));
    expect(useSession.getState().user).toEqual(member);
  });

  it("asks for the raised age to be ticked, then sends it with the same token", async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithGoogle).mockRejectedValueOnce(detailsRequired(18));
    vi.mocked(finishGoogleSignUp)
      .mockRejectedValueOnce(refusal(ErrorCode.AGE_CONFIRMATION_REQUIRED, 400, { minimumAge: 21 }))
      .mockResolvedValueOnce({ signedIn: true, user: member });
    show(<RegisterForm minimumAge={18} />);
    await chooseGoogle(user);
    await user.click(await screen.findByRole("checkbox", { name: /I agree to the/ }));
    await user.click(screen.getByRole("checkbox", { name: "I confirm I am 18 or older." }));
    await user.click(screen.getByRole("button", { name: /Create account/ }));

    expect(await screen.findByText("You must be 21 or older to create an account.")).toBeVisible();
    const newAge = screen.getByRole("checkbox", { name: "I confirm I am 21 or older." });
    expect(newAge).not.toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "I confirm I am 21 or older." }));
    await user.click(screen.getByRole("button", { name: /Create account/ }));
    expect(finishGoogleSignUp).toHaveBeenLastCalledWith("token-1", {
      acceptedTermsVersion: TERMS_VERSION,
      confirmedMinimumAge: 21,
    });
  });

  it("offers Google again when the token runs out on the last step, keeping the boxes", async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithGoogle)
      .mockRejectedValueOnce(detailsRequired(21, "old"))
      .mockRejectedValueOnce(detailsRequired(21, "new"));
    vi.mocked(finishGoogleSignUp).mockRejectedValueOnce(
      refusal(ErrorCode.GOOGLE_CREDENTIAL_INVALID, 401),
    );
    show(<RegisterForm minimumAge={18} />);
    await chooseGoogle(user);
    await user.click(await screen.findByRole("checkbox", { name: /I agree to the/ }));
    await user.click(screen.getByRole("checkbox", { name: /or older/ }));
    await user.click(screen.getByRole("button", { name: /Create account/ }));

    expect(await screen.findByText(/Your Google sign-in has run out/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Create account/ })).not.toBeInTheDocument();

    popup = { code: "4/second" };
    await chooseGoogle(user, "Continue with Google");
    expect(signInWithGoogle).toHaveBeenLastCalledWith("4/second");
    expect(await screen.findByRole("button", { name: /Create account/ })).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: /I agree to the/ })).toBeChecked();

    vi.mocked(finishGoogleSignUp).mockResolvedValueOnce({ signedIn: true, user: member });
    await user.click(screen.getByRole("button", { name: /Create account/ }));
    expect(finishGoogleSignUp).toHaveBeenLastCalledWith("new", expect.anything());
  });

  it("goes back to the form with another account", async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithGoogle).mockRejectedValueOnce(detailsRequired());
    show(<RegisterForm minimumAge={18} />);
    await chooseGoogle(user);
    await user.click(await screen.findByRole("button", { name: "Use another one" }));
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeInTheDocument();
  });
});

describe("Google sign-in", () => {
  it("asks for the authenticator code when the account has two-factor sign-in", async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithGoogle).mockResolvedValueOnce({
      signedIn: false,
      challenge: { twoFactorRequired: true, challengeToken: "c1", expiresIn: 300 },
    });
    show(<SignInForm />);
    await chooseGoogle(user, "Continue with Google");
    expect(await screen.findByRole("heading", { name: "One more step" })).toBeInTheDocument();
  });

  it("says nothing when the popup is closed, and asks for pop-ups when it's blocked", async () => {
    const user = userEvent.setup();
    show(<SignInForm />);
    popup = { closed: true };
    await chooseGoogle(user);
    expect(signInWithGoogle).not.toHaveBeenCalled();
    expect(screen.queryByText(/blocked/)).not.toBeInTheDocument();

    popup = { blocked: true };
    await chooseGoogle(user);
    expect(screen.getByText(/Your browser blocked Google's window/)).toBeInTheDocument();
  });

  it("removes the button for the visit when the API can't offer Google", async () => {
    const user = userEvent.setup();
    vi.mocked(signInWithGoogle).mockRejectedValueOnce(
      refusal(ErrorCode.GOOGLE_SIGN_IN_UNAVAILABLE, 503),
    );
    show(<SignInForm />);
    await chooseGoogle(user);
    expect(await screen.findByText(/Google sign-in isn't available right now/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /with Google/ })).not.toBeInTheDocument();
    expect(screen.queryByText("or")).not.toBeInTheDocument();
    // Email sign-in carries on
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("says why Google sign-in was refused", () => {
    expect(googleFailure(refusal(ErrorCode.GOOGLE_EMAIL_NOT_VERIFIED))).toBe(
      "Google hasn't confirmed this email. Use another account or sign up with email.",
    );
    expect(googleFailure(refusal(ErrorCode.GOOGLE_CREDENTIAL_INVALID, 401))).toBe(
      "Google sign-in didn't work. Try again.",
    );
    expect(googleFailure(refusal(ErrorCode.GOOGLE_ACCOUNT_CONFLICT, 409))).toBe(
      "This email is linked to a different Google account.",
    );
    expect(
      googleFailure(refusal(ErrorCode.AGE_CONFIRMATION_REQUIRED, 400, { minimumAge: 21 })),
    ).toBe("You must be 21 or older to create an account.");
  });
});
