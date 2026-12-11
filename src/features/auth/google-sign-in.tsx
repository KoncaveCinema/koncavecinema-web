// Client code without its own "use client": only client components import it, so its
// callbacks never cross from the server.

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";
import Script from "next/script";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { ErrorCode, toApiError } from "@/api";
import { finishGoogleSignUp, signInWithGoogle, type SignInOutcome } from "@/api/auth/auth-api";
import type { TwoFactorChallenge, UserProfile } from "@/api/auth/auth-schemas";
import { Button } from "@/components/ui/button";
import { env } from "@/env";
import { TERMS_VERSION } from "@/features/legal/documents";

import {
  AuthHeading,
  ConsentBox,
  FieldError,
  FormAlert,
  OrDivider,
  TermsConsentLabel,
  ageRefusal,
} from "./form-parts";
import { googleSignUpSchema, type GoogleSignUpValues } from "./schemas";

/*
 * Sign in or sign up with Google (koncavecinema-api POST /auth/google). Our button opens Google's
 * popup, which gives a one-time code; the API answers like a password sign-in, or gives a new
 * member a sign-up token to send back with the terms and the minimum age. Google's script loads
 * only on the pages that show the button.
 */

/** The parts of Google Identity Services used here */
type GoogleIdentity = {
  accounts: {
    oauth2: {
      initCodeClient(config: {
        client_id: string;
        scope: string;
        ux_mode: "popup";
        callback: (response: { code?: string; error?: string }) => void;
        error_callback?: (error: { type: string }) => void;
      }): { requestCode(): void };
    };
  };
};

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

const CLIENT_ID = env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

/** The Google "G", in Google's colours as its branding rules ask for custom buttons */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/**
 * "Continue with Google", then the "or" before the email form. It opens Google's popup, which
 * hands back a one-time code. Disabled at full size while Google's script loads; without a
 * client ID, or if the script can't load, nothing is shown and email sign-in carries on alone.
 */
export function GoogleButton({
  label,
  busy,
  onCode,
  onPopupBlocked,
  divider = true,
}: {
  label: string;
  busy: boolean;
  onCode: (code: string) => void;
  onPopupBlocked: () => void;
  divider?: boolean;
}) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!CLIENT_ID || failed) return null;

  // The popup opens from the click itself, so browsers let it through
  const choose = () => {
    const google = window.google;
    if (!google) return;
    google.accounts.oauth2
      .initCodeClient({
        client_id: CLIENT_ID,
        // Without openid Google gives no ID token, and the API refuses the code. No profile: the
        // privacy policy promises the account ID and email alone
        scope: "openid email",
        ux_mode: "popup",
        // An error here is the person declining on Google's page: nothing to say
        callback: (response) => {
          if (response.code) onCode(response.code);
        },
        // A closed popup needs no message; a blocked one does
        error_callback: (error) => {
          if (error.type === "popup_failed_to_open") onPopupBlocked();
        },
      })
      .requestCode();
  };

  return (
    <div className="space-y-6">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={() => setReady(true)}
        onError={() => setFailed(true)}
      />
      <Button
        type="button"
        variant="outline"
        size="xl"
        disabled={!ready || busy}
        onClick={choose}
        className="w-full"
      >
        <GoogleLogo />
        {busy ? "Signing in…" : label}
      </Button>
      {divider && <OrDivider />}
    </div>
  );
}

/** Why Google sign-in didn't go through, in words */
export function googleFailure(error: unknown): string {
  const apiError = toApiError(error);
  if (apiError.is(ErrorCode.GOOGLE_EMAIL_NOT_VERIFIED)) {
    return "Google hasn't confirmed this email. Use another account or sign up with email.";
  }
  if (apiError.is(ErrorCode.AGE_CONFIRMATION_REQUIRED)) return ageRefusal(apiError);
  if (apiError.is(ErrorCode.GOOGLE_CREDENTIAL_INVALID)) {
    return "Google sign-in didn't work. Try again.";
  }
  if (apiError.is(ErrorCode.GOOGLE_ACCOUNT_CONFLICT)) {
    return "This email is linked to a different Google account.";
  }
  if (apiError.is(ErrorCode.GOOGLE_SIGN_IN_UNAVAILABLE)) {
    return "Google sign-in isn't available right now. Use your email instead.";
  }
  if (apiError.is(ErrorCode.NETWORK_ERROR)) {
    return "We couldn't reach Koncave Cinema. Check your connection and try again.";
  }
  return "We couldn't sign you in with Google just now. Please try again.";
}

/** A new member's Google account, waiting for the terms and the age */
export type GoogleSignUp = { signUpToken: string; email: string; minimumAge: number };

/**
 * The Google sign-in's state, for the sign-in and sign-up forms: they show the finish step while
 * `signUp` is set, and hand on a signed-in member or a two-factor challenge as for a password.
 */
export function useGoogleSignIn({
  onSignedIn,
  onChallenge,
}: {
  onSignedIn: (user: UserProfile) => void;
  onChallenge: (challenge: TwoFactorChallenge) => void;
}) {
  const [signUp, setSignUp] = useState<GoogleSignUp | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  // GOOGLE_SIGN_IN_UNAVAILABLE: the button goes for the rest of the visit
  const [unavailable, setUnavailable] = useState(false);
  // The sign-up token ran out on the finish step: Google again for a new one
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);

  const settle = (outcome: SignInOutcome) => {
    setSignUp(null);
    if (outcome.signedIn) onSignedIn(outcome.user);
    else onChallenge(outcome.challenge);
  };

  const signIn = async (code: string) => {
    setFailure(null);
    setExpired(false);
    setBusy(true);
    try {
      settle(await signInWithGoogle(code));
    } catch (error) {
      const apiError = toApiError(error);
      const { email, minimumAge, signUpToken } = apiError.details;
      if (
        apiError.is(ErrorCode.GOOGLE_SIGNUP_DETAILS_REQUIRED) &&
        typeof email === "string" &&
        typeof minimumAge === "number" &&
        typeof signUpToken === "string"
      ) {
        setSignUp({ signUpToken, email, minimumAge });
        return;
      }
      if (apiError.is(ErrorCode.GOOGLE_SIGN_IN_UNAVAILABLE)) setUnavailable(true);
      setFailure(googleFailure(apiError));
    } finally {
      setBusy(false);
    }
  };

  /** Sends the boxes; true when the minimum age was raised meanwhile and needs ticking again */
  const finish = async (account: GoogleSignUp): Promise<boolean> => {
    setFailure(null);
    try {
      settle(
        await finishGoogleSignUp(account.signUpToken, {
          acceptedTermsVersion: TERMS_VERSION,
          confirmedMinimumAge: account.minimumAge,
        }),
      );
      return false;
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.is(ErrorCode.GOOGLE_CREDENTIAL_INVALID)) {
        setExpired(true);
        setFailure("Your Google sign-in has run out. Continue with Google again to finish.");
        return false;
      }
      if (apiError.is(ErrorCode.GOOGLE_SIGN_IN_UNAVAILABLE)) setUnavailable(true);
      setFailure(googleFailure(apiError));
      // The box asks for the new age, and the token still works
      const raised = apiError.details.minimumAge;
      if (apiError.is(ErrorCode.AGE_CONFIRMATION_REQUIRED) && typeof raised === "number") {
        setSignUp({ ...account, minimumAge: raised });
        return true;
      }
      return false;
    }
  };

  return {
    signUp,
    failure,
    unavailable,
    expired,
    busy,
    /** Google's popup gave a code */
    signIn,
    /** The browser kept Google's popup from opening */
    popupBlocked: () =>
      setFailure(
        "Your browser blocked Google's window. Allow pop-ups for this site and try again.",
      ),
    /** The finish step's boxes are ticked */
    finish,
    /** Back from the finish step to the form */
    cancel: () => {
      setSignUp(null);
      setFailure(null);
      setExpired(false);
    },
  };
}

export type GoogleSignIn = ReturnType<typeof useGoogleSignIn>;

/** Our Google button for one of the forms, wired to the sign-in's state */
function GoogleChoice({
  google,
  label,
  divider,
}: {
  google: GoogleSignIn;
  label: string;
  divider?: boolean;
}) {
  return (
    <GoogleButton
      label={label}
      busy={google.busy}
      divider={divider}
      onCode={(code) => void google.signIn(code)}
      onPopupBlocked={google.popupBlocked}
    />
  );
}

/** Google's option above an email form, with why it stopped */
export function GoogleOption({ google, label }: { google: GoogleSignIn; label: string }) {
  if (google.unavailable) {
    return google.failure ? <FormAlert>{google.failure}</FormAlert> : null;
  }
  return (
    <div className="space-y-4">
      <GoogleChoice google={google} label={label} />
      {google.failure && <FormAlert>{google.failure}</FormAlert>}
    </div>
  );
}

/**
 * A new member's last step after Google: the terms and the minimum age, as at email sign-up. The
 * age is the one the API sent with GOOGLE_SIGNUP_DETAILS_REQUIRED.
 */
export function FinishGoogleSignUp({
  account,
  google,
}: {
  account: GoogleSignUp;
  google: GoogleSignIn;
}) {
  const {
    handleSubmit,
    control,
    resetField,
    formState: { errors, isSubmitting, isValid },
  } = useForm<GoogleSignUpValues>({
    resolver: zodResolver(googleSignUpSchema),
    mode: "onTouched",
  });

  const onSubmit = async () => {
    // A tick for the old age doesn't confirm the new one
    if (await google.finish(account)) resetField("confirmAge");
  };

  return (
    <div className="space-y-8">
      <AuthHeading
        title="Finish signing up"
        description={
          <>
            Signing up with Google as{" "}
            <span className="font-semibold break-all text-foreground">{account.email}</span>.
          </>
        }
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <div>
          <ConsentBox control={control} name="acceptTerms" invalid={Boolean(errors.acceptTerms)}>
            <TermsConsentLabel />
          </ConsentBox>
          <FieldError message={errors.acceptTerms?.message} />
        </div>
        <div>
          <ConsentBox control={control} name="confirmAge" invalid={Boolean(errors.confirmAge)}>
            I confirm I am {account.minimumAge} or older.
          </ConsentBox>
          <FieldError message={errors.confirmAge?.message} />
        </div>
        {google.failure && <FormAlert>{google.failure}</FormAlert>}
        {google.expired ? (
          <GoogleChoice google={google} label="Continue with Google" divider={false} />
        ) : (
          <Button
            type="submit"
            size="xl"
            disabled={!isValid || isSubmitting || google.unavailable}
            className="w-full"
          >
            {isSubmitting ? "Creating your account…" : "Create account"}
            {!isSubmitting && <ArrowRight data-icon="inline-end" />}
          </Button>
        )}
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Not the right account?{" "}
        <Button
          type="button"
          variant="link"
          onClick={google.cancel}
          className="h-auto p-0 font-semibold text-foreground underline decoration-brand"
        >
          Use another one
        </Button>
      </p>
    </div>
  );
}
