"use client";

import { Check, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { forwardRef, useState, type ComponentProps, type ReactNode } from "react";
import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";

import { ErrorCode, toApiError, type ApiError } from "@/api";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

import { PASSWORD_RULES } from "./schemas";

/* Form pieces shared by the sign-in, registration, password and identity-check forms. */

export const fieldClass =
  "h-12 w-full rounded-xl border border-white/12 bg-white/3 px-4 text-sm text-foreground transition-colors outline-none placeholder:text-muted-foreground/60 focus-visible:border-brand focus-visible:bg-white/5 aria-invalid:border-destructive";

export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="text-xs font-semibold tracking-wide text-white/80">
      {children}
    </label>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1.5 text-xs text-destructive">{message}</p>;
}

export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
    >
      {children}
    </p>
  );
}

/**
 * Why a sign-in was refused, for the members' and the staff forms. The email lock (10 failed
 * sign-ins in 15 minutes, from any device) is lifted by a password reset; the per-address limit
 * (RATE_LIMITED) only passes with time.
 */
export function signInFailure(error: unknown): ReactNode {
  const apiError = toApiError(error);
  if (apiError.is(ErrorCode.LOGIN_TEMPORARILY_LOCKED)) {
    const minutes = Math.max(1, Math.ceil(Number(apiError.details.retryAfterSeconds) / 60)) || 15;
    return (
      <>
        Too many failed attempts. Try again in {minutes} {minutes === 1 ? "minute" : "minutes"}, or{" "}
        <Link href="/forgot-password" className="font-semibold underline underline-offset-4">
          reset your password
        </Link>
        .
      </>
    );
  }
  if (apiError.is(ErrorCode.INVALID_CREDENTIALS)) {
    return "That email and password don't match an account.";
  }
  if (apiError.is(ErrorCode.RATE_LIMITED)) {
    return "Too many attempts. Please wait a few minutes and try again.";
  }
  if (apiError.is(ErrorCode.NETWORK_ERROR)) {
    return "We couldn't reach Koncave Cinema. Check your connection and try again.";
  }
  return "We couldn't sign you in just now. Please try again.";
}

/** AGE_CONFIRMATION_REQUIRED, from email or Google sign-up: the minimum was raised since the page loaded */
export function ageRefusal(error: ApiError): string {
  const age = error.details?.minimumAge;
  return typeof age === "number"
    ? `You must be ${age} or older to create an account.`
    : "You must be old enough to create an account. Reload the page and try again.";
}

/** A required tick box, with its label beside it */
export function ConsentBox<T extends FieldValues>({
  control,
  name,
  invalid,
  children,
}: {
  control: Control<T>;
  name: Path<T>;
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

/** The terms box's words, the same for email and Google sign-up */
export function TermsConsentLabel() {
  return (
    <>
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
    </>
  );
}

/**
 * For an account made with Google that has no password yet (`hasPassword` false): what needs one,
 * and how to set it. Forgot password emails a link that sets the first one.
 */
export function PasswordNeeded({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-xl text-sm text-white/65">
      {children} Set one through{" "}
      <Link
        href="/forgot-password"
        className="font-semibold text-foreground underline decoration-brand underline-offset-4"
      >
        Forgot password
      </Link>
      : we&rsquo;ll email you a link.
    </p>
  );
}

/** PASSWORD_NOT_SET: the account has no password (made with Google), or it was removed */
export const PASSWORD_NOT_SET_MESSAGE =
  "Your account doesn't have a password yet. Set one through Forgot password, then try again.";

/** "or", between Google's button and the email form */
export function OrDivider() {
  return (
    <div className="flex items-center gap-4 text-xs text-white/45" aria-hidden="true">
      <span className="h-px flex-1 bg-white/10" />
      or
      <span className="h-px flex-1 bg-white/10" />
    </div>
  );
}

/** A password field with a show/hide toggle */
export const PasswordInput = forwardRef<HTMLInputElement, ComponentProps<"input">>(
  function PasswordInput({ className, ...props }, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <div className="relative">
        <input
          ref={ref}
          type={visible ? "text" : "password"}
          className={cn(fieldClass, "pr-12", className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute top-1/2 right-3 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:text-foreground"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    );
  },
);

/** The password rules as a live checklist under a new-password field */
export function PasswordChecklist({ id, password }: { id: string; password: string }) {
  return (
    <ul id={id} className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-xs min-[380px]:grid-cols-2">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <li
            key={rule.label}
            className={cn(
              "flex items-center gap-1.5",
              met ? "text-lobby" : "text-muted-foreground",
            )}
          >
            <Check className={cn("size-3.5", !met && "opacity-30")} />
            {rule.label}
          </li>
        );
      })}
    </ul>
  );
}

const SITE = "https://koncave.invalid";

/**
 * Only same-site paths are followed after signing in, never another origin. Read the way a
 * browser reads it: "/\evil.com", or a tab or newline inside "//", also lead off the site.
 */
export function safeNext(value: string | null, fallback = "/movies"): string {
  if (!value?.startsWith("/")) return fallback;
  try {
    const url = new URL(value, SITE);
    if (url.origin !== SITE) return fallback;
    // The parsed path, so what is followed is exactly what was checked
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export function AuthHeading({ title, description }: { title: string; description: ReactNode }) {
  return (
    <div>
      <h1 className="font-display text-3xl leading-tight font-black sm:text-4xl">{title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}
