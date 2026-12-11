import { cn } from "cn";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorCode, toApiError, type ApiError } from "@/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormAlert, fieldClass } from "@/features/auth/form-parts";
import { DatePicker, SearchSelect, TimeSelect, filmOptions } from "@/components/console/pickers";
import { formatLagosDateTime, fromLagosInputs, lagosInputs } from "@/lib/format";

import { ALL_FILMS, useFilm, useFilms } from "@/api/admin/films-api";
import type { AdminShowtime } from "@/api/admin/showtimes-schemas";
import { useCreateShowtime, useUpdateShowtime } from "@/api/admin/showtimes-api";
import { useStaffSignedIn } from "../require-staff";

const MINUTE = 60_000;

export function refusal(error: ApiError): string {
  switch (error.code) {
    case ErrorCode.MOVIE_NOT_PUBLISHED:
      return "Only published films can be scheduled. Publish the film first.";
    case ErrorCode.SHOWTIME_START_IN_PAST:
      return "Choose a start time in the future.";
    case ErrorCode.PRICE_OUT_OF_RANGE:
      // The range is a finance setting, so only the API's message knows it
      return error.message;
    case ErrorCode.CURRENCY_NOT_OFFERED:
      return "Showtimes are priced in naira only.";
    case ErrorCode.PRICE_LOCKED_AFTER_SALES:
      return "Passes have sold at this price, so it can't change now. The time still can.";
    case ErrorCode.SHOWTIME_COMPLETED:
      return "This screening has finished and can't be changed.";
    case ErrorCode.SHOWTIME_ALREADY_STARTED:
      return "This screening has started, so it can't be changed now.";
    case ErrorCode.SHOWTIME_CANCELLED:
      return "This screening was cancelled, so it can't be changed.";
    default:
      return "The showtime couldn't be saved. Try again.";
  }
}

const labelClass = "text-xs font-semibold tracking-wide text-white/80";

/**
 * An edit's body: only what changed. The API reads any price in the body as a price change and
 * refuses it once a pass is paid, even at the same price, so an unchanged price is left out.
 * Empty when nothing changed.
 */
export function showtimeChanges(
  showtime: Pick<AdminShowtime, "startTime" | "basePrice">,
  startsAt: string,
  basePrice: number,
): { startTime?: string; basePrice?: number } {
  return {
    ...(Date.parse(startsAt) !== Date.parse(showtime.startTime) && { startTime: startsAt }),
    ...(basePrice !== Number(showtime.basePrice) && { basePrice }),
  };
}

interface ShowtimeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Schedules for this film (the film page); without it, the film is chosen here */
  filmId?: string;
  /** Edits this showtime instead of adding one */
  showtime?: AdminShowtime;
}

/**
 * Schedules a screening, or changes one that hasn't started. Staff type Lagos time; the API takes
 * the moment and works out the end from the film's runtime, which the dialog shows beforehand.
 */
export function ShowtimeDialog({ open, onOpenChange, filmId, showtime }: ShowtimeDialogProps) {
  const [pending, setPending] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="border border-white/10 bg-surface-1 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-lg font-bold">
            {showtime ? "Change showtime" : "Add showtime"}
          </DialogTitle>
          <DialogDescription className="text-white/55">
            Lagos time. The end is set from the film&rsquo;s runtime.
          </DialogDescription>
        </DialogHeader>
        {/* Inside the content, so the fields start afresh each time the dialog opens */}
        <ShowtimeForm
          filmId={filmId}
          showtime={showtime}
          onPendingChange={setPending}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function ShowtimeForm({
  filmId,
  showtime,
  onPendingChange,
  onDone,
}: Pick<ShowtimeDialogProps, "filmId" | "showtime"> & {
  onPendingChange: (pending: boolean) => void;
  onDone: () => void;
}) {
  const films = useFilms({ ...ALL_FILMS, status: "published" }, useStaffSignedIn());
  const create = useCreateShowtime();
  const update = useUpdateShowtime();
  const start = showtime ? lagosInputs(showtime.startTime) : { date: "", time: "20:00" };
  const [movieId, setMovieId] = useState(showtime?.movie.id ?? filmId ?? "");
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [price, setPrice] = useState(String(showtime?.basePrice ?? 5000));
  const [failure, setFailure] = useState<string | null>(null);
  // Moving a screening with paid passes emails every holder: asked once before saving
  const [confirmingMove, setConfirmingMove] = useState(false);

  const pending = create.isPending || update.isPending;
  const chosen = useFilm(showtime ? "" : movieId, useStaffSignedIn());
  const startsAt = date && time ? fromLagosInputs(date, time) : null;
  const runtime = showtime
    ? (Date.parse(showtime.endTime) - Date.parse(showtime.startTime)) / MINUTE
    : chosen.data?.durationMinutes;
  const amount = Number(price);
  const complete = Boolean(movieId && startsAt && amount > 0);
  const paidPasses = showtime?.tiers.reduce((sum, tier) => sum + tier.sold, 0) ?? 0;
  const moved =
    showtime !== undefined &&
    startsAt !== null &&
    Date.parse(startsAt) !== Date.parse(showtime.startTime);
  const changeTime = (change: () => void) => {
    change();
    setConfirmingMove(false);
  };

  async function save() {
    if (!complete || !startsAt) return;
    if (moved && paidPasses > 0 && !confirmingMove) {
      setConfirmingMove(true);
      return;
    }
    setFailure(null);
    onPendingChange(true);
    try {
      if (showtime) {
        const changes = showtimeChanges(showtime, startsAt, amount);
        // Nothing changed: nothing to send
        if (Object.keys(changes).length > 0) {
          await update.mutateAsync({ id: showtime.id, input: changes });
          toast.success("Showtime updated");
        }
      } else {
        await create.mutateAsync({
          movieId,
          startTime: startsAt,
          basePrice: amount,
          currency: "NGN",
        });
        toast.success("Showtime added");
      }
      onDone();
    } catch (error) {
      setFailure(refusal(toApiError(error)));
    } finally {
      onPendingChange(false);
    }
  }

  return (
    <>
      <form
        id="showtime-form"
        noValidate
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {!showtime && !filmId && (
          <div>
            <label htmlFor="st-film" className={labelClass}>
              Film
            </label>
            <SearchSelect
              id="st-film"
              value={movieId}
              onChange={setMovieId}
              options={filmOptions(films.data?.items)}
              loading={films.isPending}
              placeholder="Choose a published film"
              searchPlaceholder="Search films"
              emptyText="No published film by that name."
              className="mt-2"
            />
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="st-date" className={labelClass}>
              Date
            </label>
            <DatePicker
              id="st-date"
              value={date}
              onChange={(next) => changeTime(() => setDate(next))}
              disabled={{ before: new Date() }}
              className="mt-2"
            />
          </div>
          <div>
            <label htmlFor="st-time" className={labelClass}>
              Starts (WAT)
            </label>
            <TimeSelect
              id="st-time"
              value={time}
              onChange={(next) => changeTime(() => setTime(next))}
              className="mt-2"
            />
          </div>
        </div>
        <div>
          <label htmlFor="st-price" className={labelClass}>
            Base price (₦)
          </label>
          <input
            id="st-price"
            type="number"
            inputMode="decimal"
            min={1}
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            className={cn(fieldClass, "mt-2")}
          />
          <p className="mt-1.5 text-xs text-white/55">Per seat, before fees.</p>
        </div>
        {startsAt && runtime && (
          <p className="rounded-lg bg-white/4 px-3 py-2 text-xs text-white/60">
            Ends{" "}
            {formatLagosDateTime(new Date(Date.parse(startsAt) + runtime * MINUTE).toISOString())}
          </p>
        )}
        {confirmingMove && (
          <p
            role="alert"
            className="rounded-lg border border-gold/30 bg-gold/8 px-3 py-2.5 text-xs text-white/80"
          >
            {paidPasses === 1 ? "One member holds" : `${paidPasses} members hold`} a paid pass. Each
            is emailed the new time, and their pass stays valid.
          </p>
        )}
        {failure && <FormAlert>{failure}</FormAlert>}
      </form>

      <DialogFooter>
        <Button
          variant="outline"
          onClick={confirmingMove ? () => setConfirmingMove(false) : onDone}
          disabled={pending}
        >
          {confirmingMove ? "Back" : "Cancel"}
        </Button>
        <Button type="submit" form="showtime-form" disabled={!complete || pending}>
          {pending
            ? "Saving…"
            : confirmingMove
              ? "Move it and email them"
              : showtime
                ? "Save changes"
                : "Add showtime"}
        </Button>
      </DialogFooter>
    </>
  );
}
