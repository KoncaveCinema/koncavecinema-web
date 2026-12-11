"use client";

import { cn } from "cn";
import { CheckCircle2, Lock, MessageSquareOff, Send, StickyNote, UserCheck } from "lucide-react";
import Link from "next/link";
import { use, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/console/confirm-dialog";
import { PageHeader } from "@/components/console/page-header";
import { Panel } from "@/components/console/panel";
import { QueryView } from "@/components/states/query-view";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FormAlert } from "@/features/auth/form-parts";
import { useSession } from "@/features/auth/session";
import { useClearOnLeave } from "@/hooks/use-clear-on-leave";
import { formatLagosDate, formatLagosDateTime, formatMoney } from "@/lib/format";
import { ErrorCode, toApiError, type ApiError } from "@/api";

import { useLiftShadowBan } from "@/api/admin/members-api";
import { ticketTierSchema } from "@/api/showtimes/showtimes-schemas";
import {
  useSupportRequest,
  useUpdateSupportRequest,
  useWriteSupportMessage,
} from "@/api/support/support-api";
import type {
  StaffSupportRequest,
  SupportPayment,
  SupportStatus,
} from "@/api/support/support-schemas";
import { MESSAGE_MAX } from "@/features/support/requests/request-form";
import { STAFF_STATUS_LABELS, STATUS_TONES } from "@/features/support/requests/labels";
import { roomLabel } from "../rooms";
import { useStaffSignedIn } from "../require-staff";

const CRUMBS = [{ label: "Support", href: "/admin/support" }];
const ACTIVE: SupportStatus[] = ["OPEN", "IN_PROGRESS", "AWAITING_MEMBER"];

/** The API's refusal of a change, in words for this page */
function refusal(error: ApiError): string {
  if (error.is(ErrorCode.SUPPORT_REQUEST_CLOSED)) {
    return "This request is closed, so it can't change. Add a staff note instead.";
  }
  if (error.is(ErrorCode.RATE_LIMITED)) return "Too many changes in a minute. Wait a moment.";
  if (error.is(ErrorCode.VALIDATION_FAILED)) return error.messages.join(" ");
  // SUPPORT_ASSIGNEE_INVALID and anything else: the API's message says why
  return error.message;
}

function StatusPill({ status }: { status: SupportStatus }) {
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_TONES[status])}>
      {STAFF_STATUS_LABELS[status]}
    </span>
  );
}

/** The conversation, oldest first: the member, staff replies, and staff-only notes set apart */
export function Conversation({ request }: { request: StaffSupportRequest }) {
  const member = request.member.publicScreenAlias ?? request.member.email;
  return (
    <ol className="space-y-4" aria-label="Messages">
      {request.messages.map((message) => {
        const fromMember = message.from === "member";
        return (
          <li key={message.id} className={cn("flex", fromMember ? "justify-start" : "justify-end")}>
            <article
              className={cn(
                "max-w-[85%] rounded-2xl px-4 py-3 sm:max-w-[75%]",
                message.internal
                  ? "rounded-br-md border border-dashed border-gold/45 bg-gold/8"
                  : fromMember
                    ? "rounded-bl-md border border-white/10 bg-white/4"
                    : "rounded-br-md bg-brand/15",
              )}
            >
              <header className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
                {message.internal && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 font-semibold text-gold">
                    <StickyNote aria-hidden="true" className="size-3" />
                    Staff only
                  </span>
                )}
                <span className="font-semibold">
                  {fromMember ? member : (message.author?.email ?? "Koncave support")}
                </span>
                <time dateTime={message.createdAt} className="text-white/55">
                  {formatLagosDateTime(message.createdAt)}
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

/**
 * Write to the member (emailed) or a staff note (never shown or emailed to them). A closed
 * request takes notes only.
 */
export function Composer({ request }: { request: StaffSupportRequest }) {
  const write = useWriteSupportMessage();
  const closed = request.status === "CLOSED";
  const [mode, setMode] = useState<"reply" | "note">(closed ? "note" : "reply");
  const [body, setBody] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  useClearOnLeave(() => {
    setBody("");
    setFailure(null);
  });
  const note = closed || mode === "note";
  const text = body.trim();

  return (
    <form
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        if (!text) return;
        setFailure(null);
        try {
          await write.mutateAsync({ id: request.id, body: text, internal: note });
          setBody("");
          toast.success(note ? "Note added" : "Reply sent to the member");
        } catch (error) {
          const refused = toApiError(error);
          if (refused.is(ErrorCode.SUPPORT_REQUEST_CLOSED)) {
            setMode("note");
            setFailure("This request has closed, so it takes staff notes only.");
          } else setFailure(refusal(refused));
        }
      }}
      className={cn(
        "space-y-3 rounded-2xl border p-4",
        note ? "border-dashed border-gold/40 bg-gold/5" : "border-white/10",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="group" aria-label="Kind of message">
          {(
            [
              { value: "reply", label: "Reply to member", disabled: closed },
              { value: "note", label: "Staff note", disabled: false },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              disabled={option.disabled}
              aria-pressed={(note ? "note" : "reply") === option.value}
              onClick={() => setMode(option.value)}
              className={cn(
                "h-8 rounded-full border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                (note ? "note" : "reply") === option.value
                  ? option.value === "note"
                    ? "border-gold/50 bg-gold/15 text-gold"
                    : "border-brand/50 bg-brand/15 text-foreground"
                  : "border-white/10 text-white/60 hover:border-white/25 hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-white/50">
          {note
            ? "Only staff see notes. The member is never told."
            : "Emailed to the member, and shown on their request."}
        </p>
      </div>
      <label htmlFor="support-message" className="sr-only">
        {note ? "Staff note" : "Reply to the member"}
      </label>
      <Textarea
        id="support-message"
        rows={5}
        maxLength={MESSAGE_MAX}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder={note ? "What other staff should know" : "Write to the member"}
        className="min-h-32 rounded-xl px-4 py-3"
      />
      {failure && <FormAlert>{failure}</FormAlert>}
      <div className="flex justify-end">
        <Button type="submit" disabled={!text || write.isPending}>
          {note ? <StickyNote data-icon="inline-start" /> : <Send data-icon="inline-start" />}
          {write.isPending ? "Sending…" : note ? "Add note" : "Send reply"}
        </Button>
      </div>
    </form>
  );
}

/** Assign, resolve and close, each confirmed where the member hears of it */
function Actions({ request }: { request: StaffSupportRequest }) {
  const update = useUpdateSupportRequest();
  const me = useSession((state) => state.user?.id);
  const [asking, setAsking] = useState<"RESOLVED" | "CLOSED" | null>(null);
  if (request.status === "CLOSED") return null;
  const mine = request.assignee !== null && request.assignee.id === me;

  const assign = async (assigneeId: string | null) => {
    try {
      await update.mutateAsync({ id: request.id, assigneeId });
      toast.success(assigneeId ? "Assigned to you" : "Unassigned");
    } catch (error) {
      toast.error(refusal(toApiError(error)));
    }
  };

  return (
    <>
      {mine ? (
        <Button variant="outline" disabled={update.isPending} onClick={() => void assign(null)}>
          Unassign
        </Button>
      ) : (
        me && (
          <Button variant="outline" disabled={update.isPending} onClick={() => void assign(me)}>
            <UserCheck data-icon="inline-start" />
            Assign to me
          </Button>
        )
      )}
      {ACTIVE.includes(request.status) && (
        <Button onClick={() => setAsking("RESOLVED")}>
          <CheckCircle2 data-icon="inline-start" />
          Mark resolved
        </Button>
      )}
      <Button variant="outline" onClick={() => setAsking("CLOSED")}>
        <Lock data-icon="inline-start" />
        Close
      </Button>
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        title={asking === "CLOSED" ? "Close this request?" : "Mark this request resolved?"}
        consequences={
          asking === "CLOSED"
            ? [
                "The member can no longer reply; they would start a new request.",
                "Staff can still add notes.",
              ]
            : [
                "The member is emailed that it's resolved.",
                "If they reply within the reopen period, it opens again.",
              ]
        }
        confirmLabel={asking === "CLOSED" ? "Close request" : "Mark resolved"}
        pendingLabel={asking === "CLOSED" ? "Closing…" : "Saving…"}
        explainError={refusal}
        onConfirm={async () => {
          const status = asking === "CLOSED" ? "CLOSED" : "RESOLVED";
          await update.mutateAsync({ id: request.id, status });
          toast.success(status === "CLOSED" ? "Request closed" : "Marked resolved; member emailed");
        }}
      />
    </>
  );
}

/** Staff only: a chat shadow-ban, at the top where it can't be missed, with a way to lift it */
export function ShadowBanNotice({ request }: { request: StaffSupportRequest }) {
  const lift = useLiftShadowBan();
  const [asking, setAsking] = useState(false);
  const ban = request.memberContext.chatShadowBan;
  if (!ban) return null;
  return (
    <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold">
        <MessageSquareOff aria-hidden="true" className="size-4 text-destructive" />
        Shadow-banned from room chat
      </p>
      <p className="mt-1 text-white/70">
        Since {formatLagosDateTime(ban.since)}
        {ban.by && ` by ${ban.by.email}`}. Their messages reach nobody else, and they haven&rsquo;t
        been told. Don&rsquo;t mention it in a reply unless you mean to.
      </p>
      <Button size="sm" variant="outline" className="mt-3" onClick={() => setAsking(true)}>
        Lift shadow-ban
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Lift the chat shadow-ban?"
        consequences={[
          "Their messages reach everyone in the room again.",
          "This is recorded in the audit log.",
        ]}
        confirmLabel="Lift shadow-ban"
        pendingLabel="Lifting…"
        onConfirm={async () => {
          await lift.mutateAsync(request.memberContext.id);
          toast.success("Shadow-ban lifted.");
        }}
      />
    </div>
  );
}

function Check({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className={ok ? "text-lobby" : "text-white/55"}>
      {ok ? "✓" : "–"} {label}
    </li>
  );
}

function MemberPanel({ request }: { request: StaffSupportRequest }) {
  const member = request.memberContext;
  return (
    <Panel title="Member">
      <div className="space-y-4 text-sm">
        <ShadowBanNotice request={request} />
        <div>
          <Link
            href={`/admin/members/${member.id}`}
            className="font-semibold underline underline-offset-4"
          >
            {member.publicScreenAlias ?? "No screen alias"}
          </Link>
          <span className="block break-all text-white/60">{member.email}</span>
          <span className="block text-xs text-white/55">
            Joined {formatLagosDate(member.createdAt)}
          </span>
        </div>
        <ul className="space-y-1 text-xs">
          <Check ok={member.emailVerified} label="Email confirmed" />
          <Check ok={member.isPhoneVerified} label="Phone checked" />
          <Check ok={member.twoFactorEnabled} label="Two-factor sign-in on" />
        </ul>
      </div>
    </Panel>
  );
}

function refundText(payment: SupportPayment): string | null {
  if (payment.refundState === "DONE") return "Refunded";
  if (payment.refundState === "IN_PROGRESS") return "Refund in progress";
  if (payment.refundState === "PENDING") return "Refund due";
  return null;
}

function PaymentRow({ payment }: { payment: SupportPayment }) {
  const refund = refundText(payment);
  return (
    <li>
      <Link
        href={`/admin/payments?reference=${encodeURIComponent(payment.reference)}`}
        className="font-mono text-xs break-all underline underline-offset-4"
      >
        {payment.reference}
      </Link>
      <span className="block text-white/60">
        {formatMoney(payment.amount, payment.currency)} · {payment.status.toLowerCase()} ·{" "}
        {formatLagosDate(payment.createdAt)}
      </span>
      {refund && <span className="block text-xs text-gold">{refund}</span>}
    </li>
  );
}

/** The pass, payment and showtime the member linked, with the tools that act on them */
function Links({ request }: { request: StaffSupportRequest }) {
  const { pass, payment, targetShowtime } = request;
  const tier = pass && ticketTierSchema.safeParse(pass.tier);
  return (
    <>
      {pass && (
        <Panel
          title="Pass"
          footer={
            <Link
              href={`/admin/members/${request.memberContext.id}`}
              className="underline underline-offset-4"
            >
              Cancel or refund it from the member&rsquo;s page
            </Link>
          }
        >
          <div className="space-y-3 text-sm">
            <div>
              <span className="font-semibold">{pass.movieTitle}</span>
              <span className="block text-white/60">
                {formatLagosDateTime(pass.startTime)} ·{" "}
                {tier?.success ? roomLabel(tier.data) : pass.tier}
              </span>
              <span className="block font-mono text-xs text-white/55">
                {pass.seatIdentifier} · {pass.status.toLowerCase()}
              </span>
            </div>
            {pass.payments.length > 0 && (
              <ul className="space-y-2 border-t border-white/8 pt-3">
                {pass.payments.map((item) => (
                  <PaymentRow key={item.id} payment={item} />
                ))}
              </ul>
            )}
          </div>
        </Panel>
      )}
      {payment && (
        <Panel title="Payment">
          <ul className="text-sm">
            <PaymentRow payment={payment} />
          </ul>
        </Panel>
      )}
      {targetShowtime && (
        <Panel title="Showtime asked for">
          <div className="text-sm">
            <span className="font-semibold">{targetShowtime.movieTitle}</span>
            <span className="block text-white/60">
              {formatLagosDateTime(targetShowtime.startTime)}
            </span>
            <span className="block text-white/60">
              Base price {formatMoney(targetShowtime.basePrice)}
            </span>
            {targetShowtime.cancelledAt && (
              <span className="mt-1 block text-xs text-destructive">
                Cancelled {formatLagosDate(targetShowtime.cancelledAt)}
              </span>
            )}
          </div>
        </Panel>
      )}
    </>
  );
}

/** One value of the snapshot as text; nested objects are shown by their own rows */
function snapshotRows(value: unknown, path = ""): [string, string][] {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return Object.entries(value).flatMap(([key, inner]) =>
      snapshotRows(inner, path ? `${path}.${key}` : key),
    );
  }
  const text =
    value === null || value === undefined
      ? "—"
      : Array.isArray(value)
        ? JSON.stringify(value)
        : String(value);
  return [[path, text]];
}

/** The account, pass and payment as they were when the member asked: plain rows, no reading */
function Snapshot({ snapshot }: { snapshot: Record<string, unknown> }) {
  const rows = snapshotRows(snapshot);
  if (rows.length === 0) return null;
  return (
    <Panel>
      <details className="group text-sm">
        <summary className="cursor-pointer font-semibold">As it was when they asked</summary>
        <dl className="mt-3 space-y-1.5 text-xs">
          {rows.map(([key, value]) => (
            <div key={key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <dt className="break-all text-white/55">{key}</dt>
              <dd className="break-all">{value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </Panel>
  );
}

function RequestSkeleton() {
  return (
    <>
      <PageHeader crumbs={CRUMBS} title={<Skeleton className="h-8 w-72" />} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    </>
  );
}

/** /admin/support/:id: the conversation, the member as they are now, and what they linked */
export function SupportRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const request = useSupportRequest(id, useStaffSignedIn());

  return (
    <QueryView
      query={request}
      loading={<RequestSkeleton />}
      notFound={{
        title: "No request with that link",
        hint: "Closed requests are removed after the retention period.",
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
            meta={<StatusPill status={data.status} />}
            description={
              <>
                <span className="font-mono">{data.reference}</span> · {data.categoryLabel} · Asked{" "}
                {formatLagosDateTime(data.createdAt)} ·{" "}
                {data.assignee ? `Assigned to ${data.assignee.email}` : "Not assigned"}
              </>
            }
            actions={<Actions request={data} />}
          />
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="min-w-0 space-y-6">
              <Conversation request={data} />
              <Composer key={data.status === "CLOSED" ? "closed" : "open"} request={data} />
            </div>
            <aside className="space-y-6">
              <MemberPanel request={data} />
              <Links request={data} />
              {data.snapshot && <Snapshot snapshot={data.snapshot} />}
            </aside>
          </div>
        </>
      )}
    </QueryView>
  );
}
