"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { PageHeader } from "@/components/console/page-header";
import { Panel } from "@/components/console/panel";
import { SearchSelect, type Option } from "@/components/console/pickers";
import { ErrorState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupCard } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FieldLabel, FormAlert, fieldClass } from "@/features/auth/form-parts";
import { useClearOnLeave } from "@/hooks/use-clear-on-leave";
import { useViewerTimeZone } from "@/hooks/use-now";
import { toApiError } from "@/api";

import { useOpenShowtimes } from "@/api/showtimes/showtimes-api";
import { useCreateSupportRequest, useSupportCategories } from "@/api/support/support-api";
import type { LinkRule, SupportCategoryInfo } from "@/api/support/support-schemas";
import { useGetMyTickets } from "@/api/tickets/tickets-api";
import type { TicketDetail } from "@/api/tickets/tickets-schemas";
import { useSignedIn } from "@/features/auth/require-session";
import { formatMoment } from "./labels";
import {
  EMPTY_REQUEST,
  MESSAGE_MAX,
  linkRules,
  requestBody,
  requestFailure,
  requestSchema,
  type RequestInput,
  type RequestValues,
} from "./request-form";

const CRUMBS = [{ label: "Support", href: "/support" }];

/** Passes a member can ask about: paid, used or cancelled; not a hold */
const ASKABLE: TicketDetail["status"][] = ["CONFIRMED", "CHECKED_IN", "CANCELLED"];

function optional(rule: LinkRule) {
  return rule === "optional" ? (
    <span className="ml-1.5 font-normal text-white/45">(optional)</span>
  ) : null;
}

/** The member's passes as choices, upcoming then past: film, time and pass number */
function usePassOptions(enabled: boolean, timeZone: string | undefined) {
  const signedIn = useSignedIn();
  const upcoming = useGetMyTickets({ when: "upcoming", pageSize: 50 }, signedIn && enabled);
  const past = useGetMyTickets({ when: "past", pageSize: 50 }, signedIn && enabled);
  const passes = [...(upcoming.data?.items ?? []), ...(past.data?.items ?? [])].filter((pass) =>
    ASKABLE.includes(pass.status),
  );
  const options: Option[] = passes.map((pass) => ({
    value: pass.id,
    label: `${pass.movieTitle} · ${formatMoment(pass.startTime, timeZone)} · ${pass.seatIdentifier}`,
  }));
  return { options, loading: upcoming.isPending || past.isPending };
}

export function RequestForm({ categories }: { categories: SupportCategoryInfo[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const timeZone = useViewerTimeZone();
  const create = useCreateSupportRequest();
  const [failure, setFailure] = useState<string | null>(null);
  // From a pass page's "Ask support": that pass, already chosen
  const passParam = searchParams.get("pass") ?? "";

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RequestInput, unknown, RequestValues>({
    resolver: zodResolver(requestSchema(categories)),
    mode: "onTouched",
    defaultValues: { ...EMPTY_REQUEST, ticketId: passParam },
  });
  useClearOnLeave(() => {
    reset({ ...EMPTY_REQUEST, ticketId: "" });
    setFailure(null);
  });

  const category = useWatch({ control, name: "category" });
  const message = useWatch({ control, name: "message" }) ?? "";
  const rules = linkRules(categories, category);
  const chosen = categories.find((item) => item.value === category);

  const passes = usePassOptions(rules.ticketId !== "none", timeZone);
  const showtimes = useOpenShowtimes(rules.targetShowtimeId !== "none");
  const showtimeOptions: Option[] = (showtimes.data ?? []).map((showtime) => ({
    value: showtime.id,
    label: `${showtime.movie.title} · ${formatMoment(showtime.startTime, timeZone)}`,
  }));

  const onSubmit = handleSubmit(async (values) => {
    setFailure(null);
    try {
      const request = await create.mutateAsync(requestBody(values, categories));
      toast.success(`Request ${request.reference} sent`, {
        description: "We've emailed you a copy. Our reply will appear here and in your inbox.",
      });
      router.push(`/support/${request.id}`);
    } catch (error) {
      const refusal = requestFailure(toApiError(error));
      if (refusal.field)
        setError(refusal.field, { message: refusal.message }, { shouldFocus: true });
      else setFailure(refusal.message);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      <fieldset>
        <legend className="text-xs font-semibold tracking-wide text-white/80">
          What do you need help with?
        </legend>
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <RadioGroup
              value={field.value ?? ""}
              onValueChange={field.onChange}
              aria-invalid={errors.category ? true : undefined}
              className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
            >
              {categories.map((item) => (
                <RadioGroupCard key={item.value} value={item.value} className="p-4">
                  <span className="block font-semibold">{item.label}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-white/55">
                    {item.hint}
                  </span>
                </RadioGroupCard>
              ))}
            </RadioGroup>
          )}
        />
        <FieldError message={errors.category ? "Choose what this is about." : undefined} />
      </fieldset>

      {chosen && (
        <>
          {rules.ticketId !== "none" && (
            <div>
              <FieldLabel htmlFor="support-pass">The pass{optional(rules.ticketId)}</FieldLabel>
              <Controller
                control={control}
                name="ticketId"
                render={({ field }) => (
                  <SearchSelect
                    id="support-pass"
                    value={field.value}
                    onChange={field.onChange}
                    options={passes.options}
                    loading={passes.loading}
                    placeholder="Choose a pass"
                    searchPlaceholder="Search your passes"
                    emptyText="No pass by that name."
                    className="mt-2"
                  />
                )}
              />
              <FieldError message={errors.ticketId?.message} />
            </div>
          )}

          {rules.paymentReference !== "none" && (
            <div>
              <FieldLabel htmlFor="support-payment">
                Payment reference{optional(rules.paymentReference)}
              </FieldLabel>
              <input
                id="support-payment"
                autoComplete="off"
                spellCheck={false}
                placeholder="From your receipt, e.g. KNV-315090C1-17963"
                aria-invalid={errors.paymentReference ? true : undefined}
                {...register("paymentReference")}
                className={`${fieldClass} mt-2 font-mono`}
              />
              <FieldError message={errors.paymentReference?.message} />
            </div>
          )}

          {rules.targetShowtimeId !== "none" && (
            <div>
              <FieldLabel htmlFor="support-showtime">
                The showtime you&rsquo;d like instead{optional(rules.targetShowtimeId)}
              </FieldLabel>
              <Controller
                control={control}
                name="targetShowtimeId"
                render={({ field }) => (
                  <SearchSelect
                    id="support-showtime"
                    value={field.value}
                    onChange={field.onChange}
                    options={showtimeOptions}
                    loading={showtimes.isPending}
                    placeholder="Choose a showtime"
                    searchPlaceholder="Search films"
                    emptyText="No open showtime by that name."
                    className="mt-2"
                  />
                )}
              />
              <FieldError message={errors.targetShowtimeId?.message} />
            </div>
          )}

          <div>
            <FieldLabel htmlFor="support-subject">Subject</FieldLabel>
            <input
              id="support-subject"
              maxLength={150}
              placeholder="In a few words"
              aria-invalid={errors.subject ? true : undefined}
              {...register("subject")}
              className={`${fieldClass} mt-2`}
            />
            <FieldError message={errors.subject?.message} />
          </div>

          <div>
            <FieldLabel htmlFor="support-message">Message</FieldLabel>
            <Textarea
              id="support-message"
              rows={6}
              maxLength={MESSAGE_MAX}
              placeholder="What happened, and when? The more you tell us, the faster we can help."
              aria-invalid={errors.message ? true : undefined}
              aria-describedby="support-message-count"
              {...register("message")}
              className="mt-2 min-h-36 rounded-xl px-4 py-3"
            />
            <div className="mt-1.5 flex justify-between gap-4">
              <FieldError message={errors.message?.message} />
              <p id="support-message-count" className="ml-auto text-xs text-white/40 tabular-nums">
                {message.length.toLocaleString("en-GB")} / {MESSAGE_MAX.toLocaleString("en-GB")}
              </p>
            </div>
          </div>

          {failure && <FormAlert>{failure}</FormAlert>}

          <Button type="submit" size="xl" disabled={isSubmitting}>
            {isSubmitting ? "Sending…" : "Send request"}
            {!isSubmitting && <ArrowRight data-icon="inline-end" />}
          </Button>
        </>
      )}
    </form>
  );
}

/** /support/new: what it's about, then the pass, payment or showtime that kind of request needs */
export function NewSupportRequestPage() {
  const categories = useSupportCategories();
  return (
    <>
      <PageHeader
        crumbs={CRUMBS}
        title="New request"
        description="Tell us what's wrong. We'll email you a reference, and reply here and by email."
      />
      <Panel className="max-w-4xl">
        {categories.isPending ? (
          <div aria-busy="true" aria-label="Loading" className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-20 rounded-xl" />
            ))}
          </div>
        ) : categories.isError ? (
          <ErrorState title="The form couldn't load" onRetry={() => void categories.refetch()} />
        ) : (
          <RequestForm categories={categories.data} />
        )}
      </Panel>
    </>
  );
}
