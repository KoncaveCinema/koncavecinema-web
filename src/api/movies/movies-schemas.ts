import { z } from "zod";

import { ageRatingSchema, tierPricesSchema } from "../showtimes/showtimes-schemas";

/*
 * The public film replies the web app reads, checked against koncavecinema-api's openapi.json
 * (dev, 310291c; film details main, a947ba6): only the fields the screens use.
 */

/**
 * Common genres, offered as suggestions in the admin film form. A film's genres are any text
 * (API b6be2c6: 2 to 40 characters, up to 5, no repeats ignoring case)
 */
export const GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Biography",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Epic",
  "Family",
  "Fantasy",
  "Historical",
  "Horror",
  "Musical",
  "Mystery",
  "Romance",
  "Science Fiction",
  "Thriller",
  "War",
] as const;

/** A cast credit, in billing order; `part` is absent when the role isn't credited */
export const castMemberSchema = z.object({ name: z.string(), part: z.string().optional() });
export type CastMember = z.infer<typeof castMemberSchema>;

/** A crew credit, in display order; one person may hold several roles */
export const crewMemberSchema = z.object({ role: z.string(), name: z.string() });
export type CrewMember = z.infer<typeof crewMemberSchema>;

/** A public film is announced (coming soon) or published; drafts are never public */
export const publicFilmStatusSchema = z.enum(["COMING_SOON", "PUBLISHED"]);
export type PublicFilmStatus = z.infer<typeof publicFilmStatusSchema>;

const filmFields = {
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  synopsis: z.string(),
  durationMinutes: z.number(),
  ageRating: ageRatingSchema,
  // Who brought the film: at least one of the two, either may be null (API feat/film-distributor).
  // An API without distributors yet leaves the key out: read as none
  producerName: z.string().nullable(),
  distributorName: z.string().nullable().default(null),
  /** Empty until a trailer is attached */
  trailerStreamUrl: z.string(),
  posterLandscape: z.string(),
  posterPortrait: z.string(),
  status: publicFilmStatusSchema,
  /**
   * A coming-soon film's expected premiere, a Lagos calendar day ("2027-01-20"), or null for "date
   * to be announced". Display only; missing on an API without it yet
   */
  expectedPremiereDate: z.string().nullable().default(null),
  // Film details (API feat/film-credits): every one may be unset on an older film
  /** A one-line hook; null when not set */
  tagline: z.string().nullable(),
  releaseYear: z.number().nullable(),
  /** Up to 5, any text */
  genres: z.array(z.string()),
};

/**
 * GET /movies: `?upcoming=true&sort=soonest` lists the films with a screening still to come;
 * `?comingSoon=true` the announced ones, with no price, no next screening and a zero count.
 */
export const movieListItemSchema = z.object({
  ...filmFields,
  /** Start of the film's next screening, or null when nothing is scheduled */
  nextShowtimeAt: z.iso.datetime().nullable(),
  /** Screenings not yet over */
  _count: z.object({ showtimes: z.number() }),
  /** The lowest a buyer pays for a seat (Individual, fee included); null when none is open */
  priceFrom: z.object({ amount: z.number(), currency: z.string() }).nullable(),
});
export type MovieListItem = z.infer<typeof movieListItemSchema>;

/**
 * GET /movies/featured (feat/featured-films, 9b49e73): the films that lead the home page, in their
 * final order. Admin-placed films first, then films showing soonest to fill the list; coming-soon
 * films can appear, with no price and no next screening.
 */
export const featuredFilmSchema = movieListItemSchema.extend({
  /** true: placed by an admin; false: added from the schedule to fill the list */
  featured: z.boolean(),
  /** When a dated placement ends; null for the everyday lineup and schedule films */
  featuredUntil: z.iso.datetime().nullable(),
});
export type FeaturedFilm = z.infer<typeof featuredFilmSchema>;

/** A screening on the film page: every one not yet over, soonest first */
export const movieShowtimeSchema = z.object({
  id: z.string(),
  startTime: z.iso.datetime(),
  endTime: z.iso.datetime(),
  currency: z.string(),
  /** The Individual room's total, fee included */
  priceFrom: z.number(),
  tierPrices: tierPricesSchema,
});
export type MovieShowtime = z.infer<typeof movieShowtimeSchema>;

/** GET /movies/:slug: a published or coming-soon film (drafts are 404) */
export const movieDetailSchema = z.object({
  ...filmFields,
  /** NFVCB certificate: null on a coming-soon film that isn't certified yet */
  nfvcbCertNumber: z.string().nullable(),
  nfvcbCertUrl: z.string().nullable(),
  /** Up to 5, e.g. English, Igbo */
  languages: z.array(z.string()),
  cast: z.array(castMemberSchema),
  crew: z.array(crewMemberSchema),
  showtimes: z.array(movieShowtimeSchema),
});
export type MovieDetail = z.infer<typeof movieDetailSchema>;
