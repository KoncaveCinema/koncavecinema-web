"use client";

import { cn } from "cn";
import { ArrowRight, Send } from "lucide-react";
import Link from "next/link";
import { use, useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/console/page-header";
import { Panel } from "@/components/console/panel";
import { QueryView } from "@/components/states/query-view";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FormAlert } from "@/features/auth/form-parts";
import { roomLabel } from "@/features/admin/rooms";
import { useClearOnLeave } from "@/hooks/use-clear-on-leave";
import { useViewerTimeZone } from "@/hooks/use-now";
import { ErrorCode, toApiError } from "@/api";

import { ticketTierSchema } from "@/api/showtimes/showtimes-schemas";
import { useMySupportRequest, useReplyToSupportRequest } from "@/api/support/support-api";
import type { MemberSupportRequest } from "@/api/support/support-schemas";
import { useSignedIn } from "@/features/auth/require-session";
import { STATUS_LABELS, STATUS_TONES, SUPPORT_NAME, formatMoment } from "./labels";
import { MESSAGE_MAX } from "./request-form";

const CRUMBS = [{ label: "Support", href: "/support" }];

/** A pass's room in words, or as the API names it if the page doesn't know it */
function roomName(tier: string): string {
  const known = ticketTierSchema.safeParse(tier);
  return known.success ? roomLabel(known.data) : tier;
}

/** The pass, payment or showtime the request is about */
function About({ request, timeZone }: { request: MemberSupportRequest; timeZone?: string }) {
  const { pass, paymentReference, targetShowtime } = request;
  if (!pass && !paymentReference && !targetShowtime) return null;
  return (
    <Panel title="About">
      <dl className="space-y-4 text-sm">
        {pass && (
          <div>
            <dt className="text-xs text-white/55">Pass</dt>
            <dd className="mt-1">
              <Link
                href={`/dashboard/tickets/${pass.id}`}
                className="font-semibold underline underline-offset-4"
              >
                {pass.movieTitle}
              </Link>
              <span className="block text-white/60">
                {formatMoment(pass.startTime, timeZone)} · {roomName(pass.tier)}
              </span>
              <span className="block font-mono text-xs text-white/55">{pass.seatIdentifier}</span>
            </dd>
          </div>
        )}
        {paymentReference && (
          <div>
            <dt className="text-xs text-white/55">Payment reference</dt>
            <dd className="mt-1 font-mono text-xs break-all">{paymentReference}</dd>
          </div>
        )}
        {targetShowtime && (
          <div>
            <dt className="text-xs text-white/55">Showtime you asked for</dt>
            <dd className="mt-1">
              {targetShowtime.movieTitle}
              <span className="block text-white/60">
                {formatMoment(targetShowtime.startTime, timeZone)}
              </span>
            </dd>
          </div>
        )}
      </dl>
    </Panel>
  );
}

/** The conversation, oldest first: the member's messages on the right, support's on the left */
export function Conversation({
  request,
  timeZone,
}: {
  request: MemberSupportRequest;
  timeZone?: string;
}) {
  return (
    <ol className="space-y-4" aria-label="Messages">
      {request.messages.map((message) => {
        const mine = message.from === "member";
        return (
          <li key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
            <article
              className={cn(
                "max-w-[85%] rounded-2xl px-4 py-3 sm:max-w-[75%]",
                mine
                  ? "rounded-br-md bg-brand/15"
                  : "rounded-bl-md border border-white/10 bg-white/4",
              )}
            >
              <header className="flex flex-wrap items-baseline gap-x-2 text-xs">
                <span className="font-semibold">{mine ? "You" : SUPPORT_NAME}</span>
                <time dateTime={message.createdAt} className="text-white/55">
                  {formatMoment(message.createdAt, timeZone)}
                </time>
              </header>
              <p className="mt-1.5 text-sm leading-relaxed break-words whitespace-pre-wrap">
                {message.body}
              </p>
            </article>
          </li>
        );
      })}
    </ol>
  );
}

const CLOSED_NOTE = "This request is closed. Start a new request if you still need help.";

/** The reply box, or why there isn't one */
export function Reply({ request }: { request: MemberSupportRequest }) {
  const reply = useReplyToSupportRequest();
  const [body, setBody] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  useClearOnLeave(() => {
    setBody("");
    setFailure(null);
    setClosed(false);
  });

  if (!request.canReply || closed) {
    return (
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-white/70">{CLOSED_NOTE}</p>
        <Button asChild variant="outline" className="shrink-0">
          <Link href="/support/new">
            New request
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>
    );
  }

  const text = body.trim();
  return (
    <form
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        if (!text) return;
        setFailure(null);
        try {
          await reply.mutateAsync({ id: request.id, body: text });
          setBody("");
          toast.success(
            request.status === "RESOLVED" ? "Sent. We've reopened your request." : "Sent",
          );
        } catch (error) {
          const refusal = toApiError(error);
          if (refusal.is(ErrorCode.SUPPORT_REQUEST_CLOSED)) setClosed(true);
          else if (refusal.is(ErrorCode.RATE_LIMITED)) {
            setFailure("You've sent a lot of messages this hour. Try again a little later.");
          } else setFailure(refusal.messages.join(" ") || refusal.message);
        }
      }}
      className="space-y-3"
    >
      <label htmlFor="support-reply" className="sr-only">
        Your reply
      </label>
      <Textarea
        id="support-reply"
        rows={4}
        maxLength={MESSAGE_MAX}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder={
          request.status === "RESOLVED"
            ? "Still not sorted? Reply and we'll reopen it."
            : "Write a reply"
        }
        className="min-h-28 rounded-xl px-4 py-3"
      />
      <FieldError
        message={body.length >= MESSAGE_MAX ? "That's the limit for one message." : undefined}
      />
      {failure && <FormAlert>{failure}</FormAlert>}
      <div className="flex justify-end">
        <Button type="submit" disabled={!text || reply.isPending}>
          <Send data-icon="inline-start" />
          {reply.isPending ? "Sending…" : "Send"}
        </Button>
      </div>
    </form>
  );
}

function RequestSkeleton() {
  return (
    <>
      <PageHeader crumbs={CRUMBS} title={<Skeleton className="h-8 w-64" />} />
      <div className="space-y-4">
        <Skeleton className="ml-auto h-24 w-3/4 rounded-2xl" />
        <Skeleton className="h-20 w-2/3 rounded-2xl" />
      </div>
    </>
  );
}

/** /support/:id: one request as a conversation with Koncave support */
export function SupportRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const request = useMySupportRequest(id, useSignedIn());
  const timeZone = useViewerTimeZone();

  return (
    <QueryView
      query={request}
      loading={<RequestSkeleton />}
      notFound={{
        title: "We can't find that request",
        hint: "It may have been removed after it closed. Your other requests are on the Support page.",
      }}
      errorTitle="This request couldn't load"
      frame={(state) => (
        <>
          <PageHeader crumbs={CRUMBS} title="Request" />
          {state}
        </>
      )}
    >
      {(data) => (
        <>
          <PageHeader
            crumbs={CRUMBS}
            title={data.subject}
            meta={
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-medium",
                  STATUS_TONES[data.status],
                )}
              >
                {STATUS_LABELS[data.status]}
              </span>
            }
            description={
              <>
                <span className="font-mono">{data.reference}</span> · {data.categoryLabel} · Asked{" "}
                {formatMoment(data.createdAt, timeZone)}
              </>
            }
          />
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0 space-y-6">
              <Conversation request={data} timeZone={timeZone} />
              <Reply request={data} />
            </div>
            <aside>
              <About request={data} timeZone={timeZone} />
            </aside>
          </div>
        </>
      )}
    </QueryView>
  );
}
