import { zodResolver } from "@hookform/resolvers/zod";
import { cn } from "cn";
import { useState, type ReactNode } from "react";
import { Controller, useForm, useWatch, type Path } from "react-hook-form";

import { ErrorCode, toApiError, type ApiError } from "@/api";
import { useClearOnLeave } from "@/hooks/use-clear-on-leave";
import { OptionSelect } from "@/components/console/pickers";
import { Button } from "@/components/ui/button";
import { FieldError, FormAlert, fieldClass } from "@/features/auth/form-parts";
import { ratingDescription, ratingLabel } from "@/lib/format";

import type { FilmInput, FilmUpdate } from "@/api/admin/films-schemas";
import { GENRES } from "@/api/movies/movies-schemas";
import { CastFields, CrewFields, TagsField } from "./credit-fields";
import { PremiereDateField } from "./premiere-date-field";
import {
  AGE_RATINGS,
  COMMON_LANGUAGES,
  LATEST_YEAR,
  WATERMARK_MODES,
  apiFieldErrors,
  filmSchema,
  toFilmInput,
  type FilmFormInput,
  type FilmValues,
} from "./schemas";

const WATERMARK_LABEL = {
  OFF: "Off",
  SUBTLE: "Subtle: a faint viewer reference that drifts slowly",
  STRONG: "Strong: larger and more frequent, for high-value premieres",
};

export const FILM_DEFAULTS: FilmValues = {
  title: "",
  synopsis: "",
  durationMinutes: 100,
  ageRating: "PG",
  producerName: "",
  distributorName: "",
  // Empty: the API gives a new film the default share from Finance and compliance
  producerRevenueSplit: undefined,
  watermarkMode: "SUBTLE",
  tagline: "",
  expectedPremiereDate: "",
  releaseYear: null,
  genres: [],
  languages: [],
  cast: [],
  crew: [],
};

/** The share outside the range the super admin allows: the API's words, or its `{ min, max }` */
export function shareRefusal(error: ApiError): string {
  const { min, max } = error.details;
  if (error.message && error.message !== error.code) return error.message;
  return typeof min === "number" && typeof max === "number"
    ? `The producer's share must be between ${min}% and ${max}%.`
    : "That producer's share isn't allowed. Leave it empty for the standard share.";
}

function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-xs font-semibold tracking-wide text-white/80">
        {label}
      </label>
      <div className="mt-2">{children}</div>
      {error ? (
        <FieldError message={error} />
      ) : (
        hint && <p className="mt-1.5 text-xs text-white/55">{hint}</p>
      )}
    </div>
  );
}

/** A new film sends everything; an edit sends only what changed */
type Mode =
  | { initial?: undefined; onSubmit: (input: FilmInput) => Promise<unknown> }
  | { initial: FilmValues; onSubmit: (input: FilmUpdate) => Promise<unknown> };

/**
 * A film's details, as the API's CreateMovieDto takes them. Used to start a draft and to edit
 * one; the API's own field messages show under the fields when it refuses.
 */
export function FilmForm({
  submitLabel,
  pendingLabel,
  onCancel,
  splitLocked = false,
  premiereDate = false,
  ...mode
}: Mode & {
  submitLabel: string;
  pendingLabel: string;
  onCancel?: () => void;
  /** A pass for the film has been paid: the producer's share is fixed, and isn't sent */
  splitLocked?: boolean;
  /** A coming-soon film: its expected premiere can be set or moved here */
  premiereDate?: boolean;
}) {
  const editing = mode.initial !== undefined;
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting, isValid, isDirty },
  } = useForm<FilmFormInput, unknown, FilmValues>({
    resolver: zodResolver(filmSchema),
    mode: "onTouched",
    defaultValues: mode.initial ?? FILM_DEFAULTS,
  });
  // A half-written film, or unsaved edits: back to the start by the next visit
  useClearOnLeave(() => {
    reset();
    setFailure(null);
  });
  const tagline = useWatch({ control, name: "tagline" }) ?? "";

  const submit = async (form: FilmValues) => {
    setFailure(null);
    const values = splitLocked ? { ...form, producerRevenueSplit: undefined } : form;
    try {
      if (mode.initial !== undefined) await mode.onSubmit(toFilmInput(values, mode.initial));
      else await mode.onSubmit(toFilmInput(values));
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.is(ErrorCode.VALIDATION_FAILED)) {
        // Each message under the field it names, the rest above the buttons; the input stays
        const { fields, other } = apiFieldErrors(apiError.messages);
        for (const { field, message } of fields) {
          setError(field as Path<FilmFormInput>, { type: "server", message });
        }
        if (other.length) setFailure(other.join(" "));
        else if (fields.length) setFailure("Some details need changing: see the fields above.");
        return;
      }
      setFailure(
        apiError.is(ErrorCode.PRODUCER_SPLIT_LOCKED)
          ? "A pass for this film has been paid, so the producer's share can't change now."
          : apiError.is(ErrorCode.PRODUCER_SHARE_OUT_OF_RANGE)
            ? shareRefusal(apiError)
            : "The film couldn't be saved. Please try again.",
      );
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="space-y-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <Field id="title" label="Title" error={errors.title?.message} className="sm:col-span-2">
          <input
            id="title"
            {...register("title")}
            aria-invalid={Boolean(errors.title)}
            className={fieldClass}
          />
        </Field>
        <Field
          id="tagline"
          label="Tagline (optional)"
          hint={
            <span className="flex justify-between gap-4">
              <span>One line under the title on the film&rsquo;s page and the home page.</span>
              <span className="tabular-nums">{tagline.length}/150</span>
            </span>
          }
          error={errors.tagline?.message}
          className="sm:col-span-2"
        >
          <input
            id="tagline"
            maxLength={150}
            {...register("tagline")}
            aria-invalid={Boolean(errors.tagline)}
            className={fieldClass}
          />
        </Field>
        <Field
          id="synopsis"
          label="Synopsis"
          hint="Shown on the film's page. A paragraph or two, no spoilers; each new line starts a paragraph."
          error={errors.synopsis?.message}
          className="sm:col-span-2"
        >
          <textarea
            id="synopsis"
            rows={4}
            {...register("synopsis")}
            aria-invalid={Boolean(errors.synopsis)}
            className={cn(fieldClass, "h-auto resize-y py-3")}
          />
        </Field>
        {premiereDate && (
          <div className="sm:col-span-2">
            <Controller
              control={control}
              name="expectedPremiereDate"
              render={({ field }) => (
                <PremiereDateField value={field.value ?? ""} onChange={field.onChange} />
              )}
            />
            <FieldError message={errors.expectedPremiereDate?.message} />
          </div>
        )}
        <Field
          id="durationMinutes"
          label="Runtime (minutes)"
          hint="Replaced by the master video's own length once it's attached."
          error={errors.durationMinutes?.message}
        >
          <input
            id="durationMinutes"
            type="number"
            inputMode="numeric"
            min={1}
            max={360}
            {...register("durationMinutes")}
            aria-invalid={Boolean(errors.durationMinutes)}
            className={fieldClass}
          />
        </Field>
        <Field
          id="releaseYear"
          label="Release year (optional)"
          hint={`From 1900 to ${LATEST_YEAR}.`}
          error={errors.releaseYear?.message}
        >
          <input
            id="releaseYear"
            type="number"
            inputMode="numeric"
            min={1900}
            max={LATEST_YEAR}
            {...register("releaseYear")}
            aria-invalid={Boolean(errors.releaseYear)}
            className={fieldClass}
          />
        </Field>
        <Field id="ageRating" label="NFVCB rating" error={errors.ageRating?.message}>
          <Controller
            control={control}
            name="ageRating"
            render={({ field }) => (
              <OptionSelect
                id="ageRating"
                value={field.value}
                onChange={field.onChange}
                options={AGE_RATINGS.map((rating) => ({
                  value: rating,
                  label: `${ratingLabel(rating)}: ${ratingDescription(rating)}`,
                }))}
              />
            )}
          />
        </Field>
        <Field
          id="producerName"
          label="Producer (optional)"
          hint="The producer or production company."
          error={errors.producerName?.message}
        >
          <input
            id="producerName"
            // Either one is enough: typing here settles the other's message too
            {...register("producerName", { deps: ["distributorName"] })}
            aria-invalid={Boolean(errors.producerName)}
            className={fieldClass}
          />
        </Field>
        <Field
          id="distributorName"
          label="Distributor (optional)"
          hint="Who licensed the film to us, when it isn't the producer."
          error={errors.distributorName?.message}
        >
          <input
            id="distributorName"
            {...register("distributorName", { deps: ["producerName"] })}
            aria-invalid={Boolean(errors.distributorName)}
            className={fieldClass}
          />
        </Field>
        <Field
          id="producerRevenueSplit"
          label="Producer's share (%)"
          hint={
            splitLocked
              ? "Fixed: a pass for this film has been paid, so the share it was sold under stays."
              : editing
                ? "Of the base box office, before fees. Leave empty to keep the current share."
                : "Of the base box office, before fees. Leave empty for the standard share."
          }
          error={errors.producerRevenueSplit?.message}
        >
          <input
            id="producerRevenueSplit"
            type="number"
            inputMode="decimal"
            step={0.01}
            {...register("producerRevenueSplit")}
            readOnly={splitLocked}
            aria-invalid={Boolean(errors.producerRevenueSplit)}
            className={cn(fieldClass, splitLocked && "cursor-not-allowed opacity-60")}
          />
        </Field>
        <Field id="watermarkMode" label="Viewer watermark">
          <Controller
            control={control}
            name="watermarkMode"
            render={({ field }) => (
              <OptionSelect
                id="watermarkMode"
                value={field.value}
                onChange={field.onChange}
                options={WATERMARK_MODES.map((mode) => ({
                  value: mode,
                  label: WATERMARK_LABEL[mode],
                }))}
              />
            )}
          />
        </Field>
      </div>

      {/* Optional details: shown on the public pages as soon as they're saved */}
      <fieldset className="space-y-6 border-t border-white/8 pt-6">
        <legend className="sr-only">Credits and details</legend>
        <div>
          <p className="font-display text-base font-extrabold">Credits and details</p>
          <p className="mt-1 text-xs text-white/55">
            All optional, and they can change at any time, even after the film is published.
          </p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field
            id="genres"
            label="Genres"
            hint="Up to 5. Type any genre, or pick a suggestion."
            error={errors.genres?.message}
          >
            <Controller
              control={control}
              name="genres"
              render={({ field }) => (
                <TagsField
                  id="genres"
                  noun="genre"
                  suggestions={GENRES}
                  value={field.value ?? []}
                  onChange={field.onChange}
                  invalid={Boolean(errors.genres)}
                />
              )}
            />
          </Field>
          <Field id="languages" label="Languages" hint="Up to 5." error={errors.languages?.message}>
            <Controller
              control={control}
              name="languages"
              render={({ field }) => (
                <TagsField
                  id="languages"
                  noun="language"
                  suggestions={COMMON_LANGUAGES}
                  value={field.value ?? []}
                  onChange={field.onChange}
                  invalid={Boolean(errors.languages)}
                />
              )}
            />
          </Field>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide text-white/80">Cast</p>
          <p className="mt-1 mb-3 text-xs text-white/55">In billing order, lead first.</p>
          <CastFields control={control} register={register} errors={errors} />
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide text-white/80">Crew</p>
          <p className="mt-1 mb-3 text-xs text-white/55">
            In the order they should show. One person can have several roles.
          </p>
          <CrewFields control={control} register={register} setValue={setValue} errors={errors} />
        </div>
      </fieldset>

      {failure && <FormAlert>{failure}</FormAlert>}
      <div className="flex flex-wrap justify-end gap-3">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
        )}
        {/* Editing a saved film, there is nothing to save until something changes */}
        <Button type="submit" disabled={!isValid || isSubmitting || (editing && !isDirty)}>
          {isSubmitting ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
