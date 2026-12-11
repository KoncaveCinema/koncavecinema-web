"use client";

import { ArrowRight, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { use } from "react";

import { LocalTime } from "@/components/cinema/live-time";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/features/auth/require-session";
import { ScreenAliasForm } from "@/features/auth/screen-alias-form";
import { verifyEmailHref } from "@/features/auth/links";
import { useSession } from "@/features/auth/session";
import { ErrorCode, serverOffset, toApiError } from "@/api";
import { screeningPhase } from "@/lib/screening-window";
import { useClaimInvite, useGetInvitePreview } from "@/api/tickets/tickets-api";
import type { InvitePreview } from "@/api/tickets/tickets-schemas";

function claimError(code: string): string {
  switch (code) {
    case ErrorCode.EMAIL_NOT_VERIFIED:
      return "Confirm your email first. Taking you to the code…";
    case ErrorCode.SUITE_FULL:
      return "This suite is full. Ask your host whether there's another way in.";
    case ErrorCode.SUITE_NOT_ACTIVE:
      return "This invite isn't active. The suite may not be paid for yet, or the screening has ended.";
    case ErrorCode.SUITE_CLAIM_IN_PROGRESS:
      return "We're already adding you to this suite. One moment, then try again.";
    case ErrorCode.RATE_LIMITED:
      return "Too many tries. Please wait a minute and try again.";
    default:
      return "We couldn't add you to the suite. Please try again.";
  }
}

function PreviewCard({ preview, code }: { preview: InvitePreview; code: string }) {
  return (
    <article className="overflow-hidden rounded-3xl border border-white/10 bg-surface-1 text-left">
      <div className="relative aspect-video">
        <Image
          src={preview.posterLandscape}
          alt=""
          fill
          sizes="(min-width: 640px) 32rem, 100vw"
          className="object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,var(--color-surface-1)_100%)]"
        />
      </div>
      <div className="px-6 pb-6">
        <p className="text-[0.7rem] font-bold tracking-[0.28em] text-brand-text uppercase">
          Private suite · invite {code.toUpperCase()}
        </p>
        <p className="mt-2 font-display text-2xl leading-tight font-extrabold">
          {preview.movieTitle}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-white/55">Starts</dt>
            <dd className="mt-1 font-medium">
              <LocalTime iso={preview.startTime} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-white/55">Hosted by</dt>
            <dd className="mt-1 font-medium">{preview.hostAlias}</dd>
          </div>
          <div>
            <dt className="text-xs text-white/55">Seats left</dt>
            <dd className="mt-1 flex items-center gap-1.5 font-medium">
              <Users className="size-4 text-gold" />
              {preview.seatsLeft}
            </dd>
          </div>
        </dl>
      </div>
    </article>
  );
}

/**
 * /invite/[code]: a private suite guest sees what they are joining first (no sign-in), then takes
 * their seat. Claiming needs an account, so a signed-out guest goes through sign-in or
 * registration and comes straight back here.
 */
export function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const pathname = usePathname();
  const router = useRouter();
  const status = useSession((state) => state.status);
  const needsAlias = useSession((state) => !state.user?.publicScreenAlias);
  const email = useSession((state) => state.user?.email);
  const preview = useGetInvitePreview(code);
  const claim = useClaimInvite(code);
  const next = encodeURIComponent(pathname);

  /**
   * Takes the seat. With the doors open (the lobby, or the film playing) the guest goes straight
   * in and knocks; before that, to the new pass, with its countdown and calendar
   */
  function takeSeat() {
    claim.mutate(undefined, {
      onSuccess: (ticket) => {
        toast.success("You're on the list", {
          description: `Your pass is ${ticket.seatIdentifier}.`,
        });
        const phase = screeningPhase(ticket, Date.now() + serverOffset());
        router.replace(
          phase === "lobby" || phase === "live"
            ? `/watch/${ticket.id}`
            : `/dashboard/tickets/${ticket.id}`,
        );
      },
      // The address isn't confirmed yet: the code step, then back to this invite
      onError: (error) => {
        if (email && toApiError(error).is(ErrorCode.EMAIL_NOT_VERIFIED)) {
          router.push(verifyEmailHref(email, pathname, true));
        }
      },
    });
  }

  if (preview.isPending || status === "loading") return <PageSkeleton />;

  if (preview.isError) {
    const error = toApiError(preview.error);
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <p className="font-display text-3xl font-black">
          {error.is(ErrorCode.RATE_LIMITED) ? "Too many tries" : "This invite doesn't exist"}
        </p>
        <p className="mt-3 text-white/60">
          {error.is(ErrorCode.RATE_LIMITED)
            ? "Please wait a minute and open the link again."
            : "Check the link with your host. Invite links look like koncavecinema.com/invite/VIP-3F9A0C71BE."}
        </p>
        <Button asChild size="xl" className="mt-8">
          <Link href="/showtimes">See showtimes</Link>
        </Button>
      </div>
    );
  }

  // The seat is taken: on the way to the pass
  if (claim.isSuccess) return <PageSkeleton />;

  const invite = preview.data;
  const closed = !invite.isActive;
  const full = invite.isActive && invite.seatsLeft === 0;

  return (
    <div className="mx-auto max-w-lg py-6 text-center">
      <h1 className="font-display text-3xl leading-tight font-black sm:text-4xl">
        {closed
          ? "This suite isn't open yet"
          : full
            ? "This suite is full"
            : "You've been invited to a private screening"}
      </h1>
      <p className="mt-3 text-white/60">
        {closed
          ? "Your host hasn't completed payment yet, or the screening is over. Check with them and try the link again."
          : full
            ? "Every seat in this suite has been taken. Ask your host whether there's another way in."
            : `${invite.hostAlias === "Your host" ? "Your host" : invite.hostAlias} saved you a seat. Take it to get your own pass, then join them when the lobby opens.`}
      </p>

      <div className="mt-8">
        <PreviewCard preview={invite} code={code} />
      </div>

      {!closed && !full && (
        <div className="mt-8">
          {status === "signed-in" ? (
            <>
              {needsAlias ? (
                // Named before the seat is taken, so the host sees who joined straight away
                <div className="rounded-2xl border border-white/10 bg-surface-1 p-5 sm:p-6">
                  <p className="text-left font-semibold">What should your host call you?</p>
                  <div className="mt-4">
                    <ScreenAliasForm
                      id="invite-alias"
                      submitLabel="Take my seat"
                      pendingLabel="Taking your seat…"
                      help="Shown to your host and the others in this suite."
                      onSaved={takeSeat}
                    />
                  </div>
                </div>
              ) : (
                <Button size="xl" disabled={claim.isPending} onClick={takeSeat}>
                  {claim.isPending ? "Taking your seat…" : "Take my seat"}
                  {!claim.isPending && <ArrowRight data-icon="inline-end" />}
                </Button>
              )}
              {claim.isError && (
                <p role="alert" className="mt-4 text-sm text-destructive">
                  {claimError(toApiError(claim.error).code)}
                </p>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <Button asChild size="xl">
                <Link href={`/register?next=${next}`}>Create an account to join</Link>
              </Button>
              <Link
                href={`/login?next=${next}`}
                className="text-sm text-white/60 underline underline-offset-4 hover:text-foreground"
              >
                I already have an account
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
