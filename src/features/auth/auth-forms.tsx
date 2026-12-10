"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Check, MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { Controller, useForm, useWatch, type Control } from "react-hook-form";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { TERMS_VERSION } from "@/features/legal/documents";
import { ErrorCode, toApiError } from "@/api";
import { register, requestPasswordReset, resetPassword, signIn } from "@/api/auth/auth-api";
import type { UserProfile } from "@/api/auth/auth-schemas";
import { useClearOnLeave } from "@/hooks/use-clear-on-leave";
import { cn } from "@/lib/utils";

import {
  AuthHeading,
  FieldError,
  FieldLabel,
  FormAlert,
  PasswordChecklist,
  PasswordInput,
  fieldClass,
  safeNext,
  signInFailure,
} from "./form-parts";
import {
  forgotPasswordSchema,
  registerSchema,
  resetPasswordSchema,
  signInSchema,
  type ForgotPasswordValues,
  type RegisterValues,
  type ResetPasswordValues,
  type SignInValues,
} from "./schemas";
import { verifyEmailHref } from "./links";
import { isStaff } from "./roles";
import { SignedInRedirect } from "./require-session";
import { useSession } from "./session";
import { TwoFactorStep, useCodeStep } from "./two-factor-step";

/* The four auth forms. Each sends the API's request shape and branches on its error codes. */

function withNext(path: string, next: string | null) {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

export function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const afterReset = searchParams.get("reset") === "1";
  const setUser = useSession((state) => state.setUser);
  // Signed in, until the next page has loaded: the form stays as it is, its button working
  const [leaving, startLeaving] = useTransition();
  const [failure, setFailure] = useState<ReactNode>(null);
  // Two-factor sign-in on: the password was right, the app's code comes next
  const codeStep = useCodeStep();
  const {
    register: field,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    // Checked on press, and the button stays enabled: a password manager fills the fields
    // without telling the page, so a button waiting for valid fields would look stuck
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  // What was typed stays on screen while signing in, and is gone by the next visit
  useClearOnLeave(() => {
    reset();
    setFailure(null);
  });

  // The dashboard (or the page asked for) loads while the member types, so it opens at once
  useEffect(() => {
    router.prefetch(safeNext(next, "/dashboard"));
  }, [next, router]);

  const signedIn = (user: UserProfile) => {
    // Said at once, while the next page loads
    toast.success(user.emailVerified ? "Signed in" : "Signed in. Confirm your email to go on");
    setUser(user);
    // Without somewhere to return to: staff go to their console, members to their dashboard
    const destination = safeNext(next, isStaff(user.role) ? "/admin" : "/dashboard");
    // Sign-up left at the code step: finish it first, then on to where they were going
    startLeaving(() =>
      router.replace(
        user.emailVerified ? destination : verifyEmailHref(user.email, destination, true),
      ),
    );
  };

  const onSubmit = async (values: SignInValues) => {
    setFailure(null);
    try {
      const outcome = await signIn(values.email, values.password);
      if (outcome.signedIn) signedIn(outcome.user);
      else codeStep.ask(outcome.challenge);
    } catch (error) {
      setFailure(signInFailure(error));
    }
  };

  if (codeStep.challenge) {
    return (
      <TwoFactorStep
        challenge={codeStep.challenge}
        onSignedIn={signedIn}
        onRestart={(reason) => {
          codeStep.back();
          setFailure(reason ?? null);
        }}
      />
    );
  }

  return (
    <div className="space-y-8">
      <SignedInRedirect next={next} />
      <AuthHeading
        title="Welcome back"
        description={
          next
            ? "Sign in to hold your seat. You'll come straight back to your booking."
            : "Sign in to book your next premiere."
        }
      />
      {afterReset && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-lobby/30 bg-lobby/8 p-4 text-sm"
        >
          <Check className="size-4 shrink-0 text-lobby" />
          Password saved. Sign in to continue.
        </p>
      )}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <div>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <input
            id="email"
            type="email"
            autoComplete="email"
            aria-invalid={errors.email ? true : undefined}
            {...field("email")}
            className={cn(fieldClass, "mt-2")}
          />
          <FieldError message={errors.email?.message} />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Link
              href="/forgot-password"
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Forgot password?
            </Link>
          </div>
          <div className="mt-2">
            <PasswordInput
              id="password"
              autoComplete="current-password"
              aria-invalid={errors.password ? true : undefined}
              {...field("password")}
            />
          </div>
          <FieldError message={errors.password?.message} />
        </div>
        {failure && <FormAlert>{failure}</FormAlert>}
        <Button type="submit" size="xl" disabled={isSubmitting || leaving} className="w-full">
          {isSubmitting || leaving ? "Signing in…" : "Sign in"}
          {!isSubmitting && !leaving && <ArrowRight data-icon="inline-end" />}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        New to Koncave?{" "}
        <Link
          href={withNext("/register", next)}
          className="font-semibold text-foreground underline decoration-brand underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}

/** The API's refusal of a sign-up, in words */
export function registerFailure(error: unknown): string {
  const apiError = toApiError(error);
  if (apiError.is(ErrorCode.EMAIL_ALREADY_REGISTERED)) {
    return "An account already uses that email. Sign in instead.";
  }
  if (apiError.is(ErrorCode.AGE_CONFIRMATION_REQUIRED)) {
    // The minimum was raised since the page loaded
    const age = apiError.details?.minimumAge;
    return typeof age === "number"
      ? `You must be ${age} or older to create an account.`
      : "You must be old enough to create an account. Reload the page and try again.";
  }
  if (apiError.is(ErrorCode.VALIDATION_FAILED)) return apiError.messages.join(" ");
  return "We couldn't create your account just now. Please try again.";
}

/** A required tick box, with its label beside it */
function ConsentBox({
  control,
  name,
  invalid,
  children,
}: {
  control: Control<RegisterValues>;
  name: "acceptTerms" | "confirmAge";
  invalid: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/2 p-4 text-sm text-muted-foreground transition-colors has-data-[state=checked]:border-white/25">
      <Controller
        control={control}
        name={name}
        render={({ field: box }) => (
          <Checkbox
            id={name}
            ref={box.ref}
            checked={box.value === true}
            onCheckedChange={(checked) => box.onChange(checked === true)}
            onBlur={box.onBlur}
            aria-invalid={invalid ? true : undefined}
            className="mt-0.5"
          />
        )}
      />
      <label htmlFor={name} className="cursor-pointer">
        {children}
      </label>
    </div>
  );
}

/**
 * `minimumAge` comes from the API (the super admin can change it); null while the API can't be
 * read, when sign-up couldn't go through anyway.
 */
export function RegisterForm({ minimumAge }: { minimumAge: number | null }) {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register: field,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting, isValid },
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema), mode: "onTouched" });
  const password = useWatch({ control, name: "password" }) ?? "";
  useClearOnLeave(() => {
    reset();
    setFailure(null);
  });

  const onSubmit = async (values: RegisterValues) => {
    if (minimumAge === null) return;
    setFailure(null);
    try {
      await register({
        email: values.email,
        password: values.password,
        acceptedTermsVersion: TERMS_VERSION,
        confirmedMinimumAge: minimumAge,
      });
      toast.success("Account created. We've emailed you a code");
      // The account exists; confirming the address with the emailed code signs them in
      router.replace(verifyEmailHref(values.email, next));
    } catch (error) {
      setFailure(registerFailure(error));
    }
  };

  return (
    <div className="space-y-8">
      <SignedInRedirect next={next} home="/movies" />
      <AuthHeading
        title="Create your account"
        description="One account for every premiere and private suite you book."
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <div>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <input
            id="email"
            type="email"
            autoComplete="email"
            aria-invalid={errors.email ? true : undefined}
            {...field("email")}
            className={cn(fieldClass, "mt-2")}
          />
          <FieldError message={errors.email?.message} />
        </div>
        <div>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <div className="mt-2">
            <PasswordInput
              id="password"
              autoComplete="new-password"
              aria-invalid={errors.password ? true : undefined}
              aria-describedby="password-rules"
              {...field("password")}
            />
          </div>
          <PasswordChecklist id="password-rules" password={password} />
        </div>
        <div>
          <ConsentBox control={control} name="acceptTerms" invalid={Boolean(errors.acceptTerms)}>
            I agree to the{" "}
            <Link href="/terms" className="text-foreground underline">
              Terms of service
            </Link>{" "}
            and{" "}
            <Link href="/refunds" className="text-foreground underline">
              Refund policy
            </Link>
            , and have read the{" "}
            <Link href="/privacy" className="text-foreground underline">
              Privacy policy
            </Link>
            .
          </ConsentBox>
          <FieldError message={errors.acceptTerms?.message} />
        </div>
        {minimumAge !== null && (
          <div>
            <ConsentBox control={control} name="confirmAge" invalid={Boolean(errors.confirmAge)}>
              I confirm I am {minimumAge} or older.
            </ConsentBox>
            <FieldError message={errors.confirmAge?.message} />
          </div>
        )}
        {minimumAge === null && (
          <FormAlert>
            Sign-up isn&rsquo;t available just now. Reload the page in a minute to try again.
          </FormAlert>
        )}
        {failure && <FormAlert>{failure}</FormAlert>}
        <Button
          type="submit"
          size="xl"
          disabled={!isValid || isSubmitting || minimumAge === null}
          className="w-full"
        >
          {isSubmitting ? "Creating your account…" : "Create account"}
          {!isSubmitting && <ArrowRight data-icon="inline-end" />}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href={withNext("/login", next)}
          className="font-semibold text-foreground underline decoration-brand underline-offset-4"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register: field,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isValid },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: "onTouched",
  });
  useClearOnLeave(() => {
    reset();
    setSentTo(null);
    setFailure(null);
  });

  const onSubmit = async (values: ForgotPasswordValues) => {
    setFailure(null);
    try {
      await requestPasswordReset(values.email);
      setSentTo(values.email);
    } catch (error) {
      setFailure(
        toApiError(error).is(ErrorCode.RATE_LIMITED)
          ? "Too many requests. Try again in a few minutes."
          : "We couldn't send the link just now. Please try again.",
      );
    }
  };

  if (sentTo) {
    return (
      <div className="space-y-6 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-lobby/12 text-lobby">
          <MailCheck className="size-6" />
        </span>
        <AuthHeading
          title="Check your email"
          description={
            <>
              If an account uses <span className="text-foreground">{sentTo}</span>, we&rsquo;ve sent
              a link to reset its password. The link works for 30 minutes.
            </>
          }
        />
        <Link
          href="/login"
          className="inline-flex text-sm font-semibold underline decoration-brand underline-offset-4"
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <AuthHeading
        title="Reset your password"
        description="Enter the email you signed up with and we'll send you a link to choose a new password."
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <div>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <input
            id="email"
            type="email"
            autoComplete="email"
            aria-invalid={errors.email ? true : undefined}
            {...field("email")}
            className={cn(fieldClass, "mt-2")}
          />
          <FieldError message={errors.email?.message} />
        </div>
        {failure && <FormAlert>{failure}</FormAlert>}
        <Button type="submit" size="xl" disabled={!isValid || isSubmitting} className="w-full">
          {isSubmitting ? "Sending…" : "Send reset link"}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link
          href="/login"
          className="font-semibold text-foreground underline decoration-brand underline-offset-4"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

/**
 * Sets a password from an emailed link: a reset, or a staff invite (the same link, with
 * `purpose=invite` added, which only changes the welcome and where staff sign in afterwards).
 */
export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const invite = searchParams.get("purpose") === "invite";
  const setUser = useSession((state) => state.setUser);
  const [expired, setExpired] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register: field,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting, isValid },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    mode: "onTouched",
  });
  const password = useWatch({ control, name: "newPassword" }) ?? "";
  useClearOnLeave(() => {
    reset();
    setExpired(false);
    setFailure(null);
  });

  const onSubmit = async (values: ResetPasswordValues) => {
    if (!token) return;
    setFailure(null);
    try {
      await resetPassword(token, values.newPassword);
      // The reset ended every session, this one included
      setUser(null);
      router.replace(invite ? "/admin/login?reset=1" : "/login?reset=1");
    } catch (error) {
      const apiError = toApiError(error);
      // A truncated or malformed link fails validation on the token: treat it as expired. The
      // password itself was already checked against the same rules before sending.
      if (apiError.is(ErrorCode.PASSWORD_RESET_TOKEN_INVALID, ErrorCode.VALIDATION_FAILED)) {
        setExpired(true);
      } else {
        setFailure("We couldn't change your password just now. Please try again.");
      }
    }
  };

  if (!token || expired) {
    return (
      <div className="space-y-6">
        <AuthHeading
          title="This link has expired or is incomplete"
          description={
            invite
              ? "Invite links work once, for 7 days. Ask the super admin to invite you again."
              : "Reset links work once, for 30 minutes. Request a new one and open it straight from the email."
          }
        />
        {!invite && (
          <Button asChild size="xl" className="w-full">
            <Link href="/forgot-password">Request a new link</Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <AuthHeading
        title={invite ? "Welcome to the Koncave team" : "Set your password"}
        description="Choose a password for your Koncave account. This link works once."
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <div>
          <FieldLabel htmlFor="new-password">New password</FieldLabel>
          <div className="mt-2">
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              aria-invalid={errors.newPassword ? true : undefined}
              aria-describedby="new-password-rules"
              {...field("newPassword")}
            />
          </div>
          <PasswordChecklist id="new-password-rules" password={password} />
        </div>
        <div>
          <FieldLabel htmlFor="confirm-password">Confirm new password</FieldLabel>
          <div className="mt-2">
            <PasswordInput
              id="confirm-password"
              autoComplete="new-password"
              aria-invalid={errors.confirmPassword ? true : undefined}
              {...field("confirmPassword")}
            />
          </div>
          <FieldError message={errors.confirmPassword?.message} />
        </div>
        {failure && <FormAlert>{failure}</FormAlert>}
        <Button type="submit" size="xl" disabled={!isValid || isSubmitting} className="w-full">
          {isSubmitting ? "Saving…" : "Save password"}
        </Button>
      </form>
    </div>
  );
}
