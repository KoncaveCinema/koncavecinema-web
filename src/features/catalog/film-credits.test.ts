import { describe, expect, it, vi } from "vitest";

import {
  cardFacts,
  madeBy,
  crewByRole,
  filmFacts,
  movieStructuredData,
  synopsisParagraphs,
} from "./film-credits";
import type { FilmDetail } from "./types";

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "https://koncavecinema.com" } }));

/* The film details on the public pages: shown when set, never a gap when not. */

const older: FilmDetail = {
  id: "f1",
  slug: "ember-and-ash",
  title: "Ember and Ash",
  // Paragraphs as staff paste them: one per line, sometimes with a blank line between
  synopsis: "A family secret surfaces.\nOn the night of a wedding,\n\nnothing stays hidden.",
  durationMinutes: 112,
  ageRating: "FIFTEEN_PLUS",
  producerName: "Koncave Originals",
  distributorName: null,
  status: "PUBLISHED",
  trailerUrl: null,
  tagline: null,
  expectedPremiereDate: null,
  releaseYear: null,
  genres: [],
  posterLandscape: "https://res.cloudinary.com/koncave/landscape.jpg",
  posterPortrait: "https://res.cloudinary.com/koncave/portrait.jpg",
  priceFrom: null,
  nextShowtimeAt: null,
  showtimeCount: 0,
  showtimes: [],
  nfvcbCertNumber: null,
  nfvcbCertUrl: null,
  languages: [],
  cast: [],
  crew: [],
};

const credited: FilmDetail = {
  ...older,
  tagline: "Love and faith against the weight of tradition.",
  releaseYear: 2026,
  genres: ["Historical", "Drama", "Romance"],
  languages: ["English", "Igbo"],
  cast: [{ name: "Henry Coxe", part: "Photographer (lead)" }, { name: "Nkem Owoh" }],
  crew: [
    { role: "Director", name: "Ifan Ifeanyi Michael" },
    { role: "Producer", name: "Kelechi Freeman Ukadike" },
    { role: "Executive Producer", name: "Kelechi Freeman Ukadike" },
    { role: "Producer", name: "Melvin Oduah" },
  ],
};

describe("film details on the public pages", () => {
  it("lists only the facts that are set, without gaps", () => {
    expect(filmFacts(older)).toEqual(["1h 52m", "NFVCB 15", "Koncave Originals"]);
    expect(filmFacts(credited)[0]).toBe("2026");
  });

  it("gives cards the year and two genres, and older films their producer as before", () => {
    expect(cardFacts(credited)).toEqual(["2026", "1h 52m", "Historical, Drama"]);
    expect(cardFacts(older)).toEqual(["1h 52m", "Koncave Originals"]);
  });

  it("names the producer, or the distributor when the producer isn't known, never null", () => {
    expect(madeBy(older)).toBe("Koncave Originals");
    expect(madeBy({ producerName: null, distributorName: "Silverbird" })).toBe(
      "Distributed by Silverbird",
    );
    expect(madeBy({ producerName: "Koncave", distributorName: "Silverbird" })).toBe("Koncave");
    expect(madeBy({ producerName: null, distributorName: null })).toBeNull();
    const distributed = { ...older, producerName: null, distributorName: "Silverbird" };
    expect(cardFacts(distributed)).toEqual(["1h 52m", "Distributed by Silverbird"]);
    expect(movieStructuredData(distributed)).not.toHaveProperty("productionCompany");
  });

  it("starts a paragraph at every line break, skipping blank lines", () => {
    expect(synopsisParagraphs(older.synopsis)).toEqual([
      "A family secret surfaces.",
      "On the night of a wedding,",
      "nothing stays hidden.",
    ]);
  });

  it("groups the crew by role in first-appearance order, keeping every credit", () => {
    expect(crewByRole(credited.crew)).toEqual([
      { role: "Director", names: ["Ifan Ifeanyi Michael"] },
      { role: "Producer", names: ["Kelechi Freeman Ukadike", "Melvin Oduah"] },
      { role: "Executive Producer", names: ["Kelechi Freeman Ukadike"] },
    ]);
  });

  it("describes the film for search engines with only what is set", () => {
    const full = movieStructuredData(credited) as Record<string, unknown>;
    expect(full).toMatchObject({
      "@type": "Movie",
      datePublished: "2026",
      genre: ["Historical", "Drama", "Romance"],
      inLanguage: ["English", "Igbo"],
      director: [{ "@type": "Person", name: "Ifan Ifeanyi Michael" }],
    });
    expect(full.actor).toHaveLength(2);
    const bare = movieStructuredData(older) as Record<string, unknown>;
    expect(bare).not.toHaveProperty("datePublished");
    expect(bare).not.toHaveProperty("actor");
    expect(bare.description).toBe(older.synopsis);
  });
});
