import { cn } from "cn";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorCode, toApiError, type ApiError } from "@/api";
import { DatePicker, SearchSelect, TimeSelect, filmOptions } from "@/components/console/pickers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError, FormAlert, fieldClass } from "@/features/auth/form-parts";
import { formatLagosDateTime, formatMoney, fromLagosInputs, lagosInputs } from "@/lib/format";

import { ALL_FILMS, useFilm, useFilms } from "@/api/admin/films-api";
import { useCreateShowtime, useUpdateShowtime } from "@/api/admin/showtimes-api";
import type { AdminShowtime, ShowtimeInput } from "@/api/admin/showtimes-schemas";
import { useStaffSignedIn } from "../require-staff";

const MINUTE = 60_000;

/** The optional room prices: the API's field, its room (for a refusal) and its seats */
const ROOMS = [
  { field: "publicPrice", tier: "PUBLIC", label: "Public Hall seat", seats: 1 },
  { field: "suite5Price", tier: "PRIVATE_5", label: "Suite of 5, whole suite", seats: 5 },
  { field: "suite10Price", tier: "PRIVATE_10", label: "Suite of 10, whole suite", seats: 10 },
] as const;
type RoomField = (typeof ROOMS)[number]["field"];
type RoomPrices = Record<RoomField, number | null>;

/** An empty room price means the room's default */
const toPrice = (text: string) => (text.trim() === "" ? null : Number(text));

/** The suite a SUITE_PRICE_BELOW_MINIMUM names, with its message; null for any other refusal */
export function suiteRefusal(
  error: ApiError,
): { tier: "PRIVATE_5" | "PRIVATE_10"; message: string } | null {
  if (error.code !== ErrorCode.SUITE_PRICE_BELOW_MINIMUM) return null;
  const { tier, minimum } = error.details;
  if ((tier !== "PRIVATE_5" && tier !== "PRIVATE_10") || typeof minimum !== "number") return null;
  const seats = tier === "PRIVATE_5" ? 5 : 10;
  return { tier, message: `The ${seats}-seat suite can't cost less than ${formatMoney(minimum)}.` };
}

export function refusal(error: ApiError): string {
  switch (error.code) {
    case ErrorCode.MOVIE_NOT_PUBLISHED:
      return "Only published films can be scheduled. Publish the film first.";
    case ErrorCode.SHOWTIME_START_IN_PAST:
      return "Choose a start time in the future.";
    case ErrorCode.PRICE_OUT_OF_RANGE:
    case ErrorCode.SUITE_PRICE_BELOW_MINIMUM:
      // The range and the suite premium are settings, so only the API's message knows them
      return error.message;
    case ErrorCode.CURRENCY_NOT_OFFERED:
      return "Showtimes are priced in naira only.";
    case ErrorCode.PRICE_LOCKED_AFTER_SALES:
      return "Passes have sold at these prices, so they can't change now. The time still can.";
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
 * refuses it once a pass is paid, even at the same price, so an unchanged price is left out. A
 * room price cleared back to its default is sent as null. Empty when nothing changed.
 */
export function showtimeChanges(
  showtime: Pick<AdminShowtime, "startTime" | "basePrice" | RoomField>,
  startsAt: string,
  basePrice: number,
  rooms: RoomPrices,
): Partial<Omit<ShowtimeInput, "movieId" | "currency">> {
  const changes: Partial<Omit<ShowtimeInput, "movieId" | "currency">> = {
    ...(Date.parse(startsAt) !== Date.parse(showtime.startTime) && { startTime: startsAt }),
    ...(basePrice !== Number(showtime.basePrice) && { basePrice }),
  };
  for (const { field } of ROOMS) {
    if (rooms[field] !== showtime[field]) changes[field] = rooms[field];
  }
  return changes;
}

/**
 * What an empty room price falls back to, as a hint. While an edit keeps its base price, a suite
 * at its default shows the API's own figure; otherwise base × seats plus today's 20% premium,
 * which a super admin can change, so the API's refusal on save is the authority.
 */
function roomHint(
  room: (typeof ROOMS)[number],
  basePrice: number,
  showtime: AdminShowtime | undefined,
): string {
  if (room.seats === 1)
    return basePrice > 0 ? `Same as Solo: ${formatMoney(basePrice)}` : "Same as Solo";
  if (showtime && showtime[room.field] === null && basePrice === showtime.basePrice) {
    return `Minimum ${formatMoney(showtime.effectivePrices[room.tier])}`;
  }
  return basePrice > 0
    ? `Minimum ${formatMoney(Math.round(basePrice * room.seats * 1.2))}`
    : "Minimum";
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
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border border-white/10 bg-surface-1 sm:max-w-lg">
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
  const [roomText, setRoomText] = useState<Record<RoomField, string>>({
    publicPrice: String(showtime?.publicPrice ?? ""),
    suite5Price: String(showtime?.suite5Price ?? ""),
    suite10Price: String(showtime?.suite10Price ?? ""),
  });
  const [failure, setFailure] = useState<string | null>(null);
  // A suite below its minimum: shown under that suite's field
  const [suiteFailure, setSuiteFailure] = useState<ReturnType<typeof suiteRefusal>>(null);
  // Moving a screening with paid passes emails every holder: asked once before saving
  const [confirmingMove, setConfirmingMove] = useState(false);

  const pending = create.isPending || update.isPending;
  const chosen = useFilm(showtime ? "" : movieId, useStaffSignedIn());
  const startsAt = date && time ? fromLagosInputs(date, time) : null;
  const runtime = showtime
    ? (Date.parse(showtime.endTime) - Date.parse(showtime.startTime)) / MINUTE
    : chosen.data?.durationMinutes;
  const amount = Number(price);
  const rooms: RoomPrices = {
    publicPrice: toPrice(roomText.publicPrice),
    suite5Price: toPrice(roomText.suite5Price),
    suite10Price: toPrice(roomText.suite10Price),
  };
  const complete = Boolean(
    movieId &&
    startsAt &&
    amount > 0 &&
    Object.values(rooms).every((room) => room === null || room > 0),
  );
  const paidPasses = showtime?.tiers.reduce((sum, tier) => sum + tier.sold, 0) ?? 0;
  // Once a pass is paid, every price is fixed (PRICE_LOCKED_AFTER_SALES); the time can still move
  const pricesLocked = paidPasses > 0;
  const changePrice = (change: () => void) => {
    change();
    setSuiteFailure(null);
  };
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
    setSuiteFailure(null);
    onPendingChange(true);
    try {
      if (showtime) {
        const changes = showtimeChanges(showtime, startsAt, amount, rooms);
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
          // An empty room price (null) keeps the room's default
          ...rooms,
          currency: "NGN",
        });
        toast.success("Showtime added");
      }
      onDone();
    } catch (error) {
      const apiError = toApiError(error);
      const suite = suiteRefusal(apiError);
      if (suite) setSuiteFailure(suite);
      else setFailure(refusal(apiError));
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
        <fieldset disabled={pricesLocked} className="space-y-4">
          <div>
            <label htmlFor="st-price" className={labelClass}>
              Solo Room price (₦)
            </label>
            <input
              id="st-price"
              type="number"
              inputMode="decimal"
              min={1}
              value={price}
              onChange={(event) => changePrice(() => setPrice(event.target.value))}
              className={cn(fieldClass, "mt-2 disabled:opacity-60")}
            />
            <p className="mt-1.5 text-xs text-white/55">Per seat, before VAT and fees.</p>
          </div>
          <div className="space-y-4 rounded-xl border border-white/8 p-4">
            <div>
              <p className={labelClass}>Room prices (optional)</p>
              <p className="mt-1 text-xs text-white/55">
                Leave one empty to use its default. Suites are priced whole, before VAT and fees.
              </p>
            </div>
            {ROOMS.map((room) => {
              const id = `st-${room.field}`;
              const error = suiteFailure?.tier === room.tier ? suiteFailure.message : undefined;
              return (
                <div key={room.field}>
                  <label htmlFor={id} className={labelClass}>
                    {room.label} (₦)
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      id={id}
                      type="number"
                      inputMode="decimal"
                      min={1}
                      value={roomText[room.field]}
                      placeholder={roomHint(room, amount, showtime)}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? `${id}-error` : undefined}
                      onChange={(event) =>
                        changePrice(() =>
                          setRoomText((text) => ({ ...text, [room.field]: event.target.value })),
                        )
                      }
                      className={cn(fieldClass, "disabled:opacity-60")}
                    />
                    {roomText[room.field] !== "" && (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-12"
                        aria-label={`Clear the ${room.label} price`}
                        onClick={() =>
                          changePrice(() => setRoomText((text) => ({ ...text, [room.field]: "" })))
                        }
                      >
                        Clear
                      </Button>
                    )}
                  </div>
                  <div id={`${id}-error`}>
                    <FieldError message={error} />
                  </div>
                </div>
              );
            })}
          </div>
          {pricesLocked && (
            <p className="text-xs text-white/55">
              Passes have sold, so the prices can&rsquo;t change. The time still can.
            </p>
          )}
        </fieldset>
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
