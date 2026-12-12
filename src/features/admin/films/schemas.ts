import { z } from "zod";

import type { FilmInput, FilmUpdate } from "@/api/admin/films-schemas";

/* The film forms' rules, mirroring the API's CreateMovieDto and BindNfvcbComplianceDto, so a
   mistake is caught under its field before the request is sent. */

export const AGE_RATINGS = ["G", "PG", "TWELVE_PLUS", "FIFTEEN_PLUS", "EIGHTEEN_PLUS"] as const;
export const WATERMARK_MODES = ["OFF", "SUBTLE", "STRONG"] as const;

/** The API takes a release year up to next year */
export const LATEST_YEAR = new Date().getFullYear() + 1;
export const MAX_CAST = 60;
export const MAX_CREW = 40;
/** Offered as one-tap additions; any language can be typed */
export const COMMON_LANGUAGES = [
  "English",
  "Igbo",
  "Yoruba",
  "Hausa",
  "Nigerian Pidgin",
  "French",
] as const;
/** Offered for a crew row's role; any role can be typed */
export const CREW_ROLES = [
  "Director",
  "Producer",
  "Executive Producer",
  "Associate Producer",
  "Screenwriter",
  "Cinematographer",
  "Editor",
  "Composer",
] as const;

/** Neither a producer nor a distributor */
export const NEEDS_A_SOURCE = "Add the producer, the distributor, or both.";

export const filmSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Give the film's title (at least 2 characters).")
      .max(255, "Keep the title under 255 characters."),
    synopsis: z.string().trim().min(10, "Write a synopsis of at least 10 characters."),
    durationMinutes: z.coerce
      .number<string | number>()
      .int("Whole minutes only.")
      .min(1, "The runtime must be at least a minute.")
      .max(360, "The runtime can be at most 360 minutes."),
    ageRating: z.enum(AGE_RATINGS, { error: "Choose the NFVCB rating." }),
    // Who brought the film: at least one of the two (checked below), either may be empty
    producerName: z.string().trim().max(255, "Keep it under 255 characters."),
    distributorName: z.string().trim().max(255, "Keep it under 255 characters."),
    // Empty: the default share. The allowed range is a finance setting the API checks; 50 to 95
    // is its hard limit
    producerRevenueSplit: z
      .union([
        z.literal("").transform(() => undefined),
        z.coerce
          .number<string | number>()
          .min(50, "The producer's share is between 50% and 95%.")
          .max(95, "The producer's share is between 50% and 95%.")
          .refine(
            (share) => /^\d+(\.\d{1,2})?$/.test(String(share)),
            "Use at most 2 decimal places.",
          ),
      ])
      .optional(),
    watermarkMode: z.enum(WATERMARK_MODES),
    // Film details: all optional, as the API's CreateMovieDto takes them
    tagline: z.string().trim().max(150, "Keep the tagline to 150 characters."),
    // A coming-soon film's expected premiere ("2027-01-20"), or empty for "date to be announced"
    expectedPremiereDate: z.string(),
    // Empty: not set
    releaseYear: z
      .union([
        z.literal("").transform(() => null),
        z.coerce
          .number<string | number>()
          .int("A year, like 2026.")
          .min(1900, `A year from 1900 to ${LATEST_YEAR}.`)
          .max(LATEST_YEAR, `A year from 1900 to ${LATEST_YEAR}.`),
      ])
      .nullable(),
    // Any text, as the API takes it since b6be2c6; the 19 common ones are suggestions only
    genres: z
      .array(z.string().trim().min(2, "At least 2 characters.").max(40, "At most 40 characters."))
      .max(5, "Add up to 5 genres.")
      .refine(
        (genres) => new Set(genres.map((genre) => genre.toLowerCase())).size === genres.length,
        "Each genre may appear once.",
      ),
    languages: z
      .array(z.string().trim().min(2, "At least 2 characters.").max(40, "At most 40 characters."))
      .max(5, "Add up to 5 languages."),
    cast: z
      .array(
        z.object({
          name: z
            .string()
            .trim()
            .min(1, "Give the name, or remove the row.")
            .max(100, "At most 100 characters."),
          part: z.string().trim().max(100, "At most 100 characters."),
        }),
      )
      .max(MAX_CAST, `Up to ${MAX_CAST} cast members.`),
    crew: z
      .array(
        z.object({
          role: z
            .string()
            .trim()
            .min(1, "Give the role, e.g. Director.")
            .max(60, "At most 60 characters."),
          name: z
            .string()
            .trim()
            .min(1, "Give the name, or remove the row.")
            .max(100, "At most 100 characters."),
        }),
      )
      .max(MAX_CREW, `Up to ${MAX_CREW} crew credits.`),
  })
  // Every film has a producer, a distributor, or both: said under both fields
  .superRefine((film, context) => {
    if (film.producerName || film.distributorName) return;
    for (const path of ["producerName", "distributorName"]) {
      context.addIssue({ code: "custom", path: [path], message: NEEDS_A_SOURCE });
    }
  });

export type FilmValues = z.infer<typeof filmSchema>;
/** What the form holds while typing (number fields arrive as text) */
export type FilmFormInput = z.input<typeof filmSchema>;

/** The form's values as the API takes them: details unset are null, rows only their own keys */
function asInput(values: FilmValues): Required<FilmInput> {
  return {
    title: values.title,
    synopsis: values.synopsis,
    durationMinutes: values.durationMinutes,
    ageRating: values.ageRating,
    // An empty string is refused: an emptied one is null
    producerName: values.producerName || null,
    distributorName: values.distributorName || null,
    // Undefined (empty) is left out of the request by the JSON body
    producerRevenueSplit: values.producerRevenueSplit as number,
    watermarkMode: values.watermarkMode,
    // An empty string is refused: no tagline is null
    tagline: values.tagline || null,
    expectedPremiereDate: values.expectedPremiereDate || null,
    releaseYear: values.releaseYear,
    genres: values.genres,
    languages: values.languages,
    // A part left empty is left out
    cast: values.cast.map(({ name, part }) => (part ? { name, part } : { name })),
    crew: values.crew.map(({ role, name }) => ({ role, name })),
  };
}

/**
 * What the API is sent. A new film (no `initial`): everything, leaving out details that are
 * unset. An edit: only the fields that changed, a changed list whole in its new order (`[]` to
 * empty it), a cleared tagline or year as null.
 */
export function toFilmInput(values: FilmValues): FilmInput;
export function toFilmInput(values: FilmValues, initial: FilmValues): FilmUpdate;
export function toFilmInput(values: FilmValues, initial?: FilmValues): FilmInput | FilmUpdate {
  const input = asInput(values);
  if (!initial) {
    const {
      // Set when announcing or on a coming-soon film, never on a new draft
      expectedPremiereDate: _premiere,
      producerName,
      distributorName,
      tagline,
      releaseYear,
      genres,
      languages,
      cast,
      crew,
      ...rest
    } = input;
    return {
      ...rest,
      ...(producerName !== null && { producerName }),
      ...(distributorName !== null && { distributorName }),
      ...(tagline !== null && { tagline }),
      ...(releaseYear !== null && { releaseYear }),
      ...(genres.length > 0 && { genres }),
      ...(languages.length > 0 && { languages }),
      ...(cast.length > 0 && { cast }),
      ...(crew.length > 0 && { crew }),
    };
  }
  const before = asInput(initial);
  const changed: FilmUpdate = Object.fromEntries(
    Object.entries(input).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key as keyof FilmInput]),
    ),
  );
  return changed;
}

/** A pasted list read into rows, and the lines that don't follow the format */
export interface PastedCredits<Row> {
  rows: Row[];
  problems: { line: number; text: string }[];
}

/** The lines of a pasted list: trimmed, blank ones skipped, each with its line number */
function pastedLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line, index) => ({ line: index + 1, text: line.trim() }))
    .filter(({ text }) => text);
}

const CAST_LINE_LIMIT = { name: 100, part: 100 };

/**
 * A pasted cast, one per line in billing order: `Name - Part`, or just `Name` when the part
 * isn't credited. Any dash works between them (-, – or —), with a space either side so a
 * hyphenated name stays whole.
 */
export function parseCast(text: string): PastedCredits<{ name: string; part: string }> {
  const result: PastedCredits<{ name: string; part: string }> = { rows: [], problems: [] };
  for (const { line, text: entry } of pastedLines(text)) {
    // A dash with nothing after it ("Name -") means no part
    const [name = "", ...rest] = entry.replace(/\s+[-–—]$/, "").split(/\s+[-–—]\s+/);
    const part = rest.join(" - ").trim();
    if (!name.trim() || name.length > CAST_LINE_LIMIT.name || part.length > CAST_LINE_LIMIT.part) {
      result.problems.push({ line, text: entry });
    } else {
      result.rows.push({ name: name.trim(), part });
    }
  }
  return result;
}

/**
 * A pasted crew, one role per line in display order: `Role: Name`. Several people in one role
 * are separated by commas (`Producer: Kelechi Ukadike, Melvin Oduah`), each becoming a credit.
 */
export function parseCrew(text: string): PastedCredits<{ role: string; name: string }> {
  const result: PastedCredits<{ role: string; name: string }> = { rows: [], problems: [] };
  for (const { line, text: entry } of pastedLines(text)) {
    const colon = entry.indexOf(":");
    const role = entry.slice(0, colon).trim();
    const names = entry
      .slice(colon + 1)
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);
    if (
      colon < 1 ||
      !role ||
      role.length > 60 ||
      !names.length ||
      names.some((n) => n.length > 100)
    ) {
      result.problems.push({ line, text: entry });
    } else {
      result.rows.push(...names.map((name) => ({ role, name })));
    }
  }
  return result;
}

/** The form's fields the API names at the start of its messages, e.g. "cast.3.name must be…" */
const API_FIELD =
  /^(title|synopsis|durationMinutes|ageRating|producerName|distributorName|producerRevenueSplit|watermarkMode|tagline|expectedPremiereDate|releaseYear|genres|languages|cast\.\d+\.(?:name|part)|crew\.\d+\.(?:role|name)|cast|crew)\b/;

/**
 * A VALIDATION_FAILED reply's messages, sorted: those that name a field go under it, the rest
 * in the form's alert. "Each genre must be one of…" names no field, but is the genres'.
 */
export function apiFieldErrors(messages: string[]): {
  fields: { field: string; message: string }[];
  other: string[];
} {
  const fields: { field: string; message: string }[] = [];
  const other: string[] = [];
  for (const message of messages) {
    const field =
      message.match(API_FIELD)?.[1] ??
      // "Give the film's producer, its distributor, or both." names no field: the producer's
      (/\bproducer\b.*\bdistributor\b/i.test(message)
        ? "producerName"
        : /\bgenre/i.test(message)
          ? "genres"
          : /\blanguage/i.test(message)
            ? "languages"
            : null);
    if (field) fields.push({ field, message });
    else other.push(message);
  }
  return { fields, other };
}

export const certificateSchema = z.object({
  nfvcbCertNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^NFVCB\/[A-Z0-9/-]+$/, "Use the number as printed, e.g. NFVCB/2026/CAT-A/09841."),
  nfvcbCertUrl: z.url("Link to the certificate's scan or PDF (https://…)."),
});

export type CertificateValues = z.infer<typeof certificateSchema>;

export const POSTER_RULES = {
  types: ["image/jpeg", "image/png", "image/webp"],
  maxBytes: 5 * 1024 * 1024,
};

/** What's wrong with a poster file before it's sent, or null when it can go */
export function posterProblem(
  file: { type: string; size: number },
  maxBytes = POSTER_RULES.maxBytes,
) {
  if (!POSTER_RULES.types.includes(file.type)) return "Use a JPEG, PNG or WebP image.";
  if (file.size > maxBytes)
    return `Posters can be at most ${Math.round(maxBytes / 1024 / 1024)} MB.`;
  return null;
}
