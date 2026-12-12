import { describe, expect, it } from "vitest";

import {
  apiFieldErrors,
  filmSchema,
  parseCast,
  parseCrew,
  toFilmInput,
  type FilmValues,
} from "./schemas";

/* What the film form sends: the API's rules for film details, and its errors under the fields. */

const saved: FilmValues = filmSchema.parse({
  title: "The Black Book",
  synopsis: "A long enough synopsis for the form to accept it as written.",
  durationMinutes: 112,
  ageRating: "PG",
  producerName: "Koncave Originals",
  distributorName: "",
  producerRevenueSplit: 85,
  watermarkMode: "SUBTLE",
  tagline: "Love and faith against the weight of tradition.",
  expectedPremiereDate: "",
  releaseYear: 2026,
  genres: ["Historical", "Drama"],
  languages: ["English", "Igbo"],
  cast: [
    { name: "Henry Coxe", part: "Lead" },
    { name: "Nkem Owoh", part: "" },
  ],
  crew: [{ role: "Director", name: "Ifan Ifeanyi Michael" }],
});

describe("sending a film", () => {
  it("sends a new film's details, leaving out those not set", () => {
    const input = toFilmInput({ ...saved, tagline: "", releaseYear: null, crew: [] });
    expect(input).not.toHaveProperty("tagline");
    expect(input).not.toHaveProperty("releaseYear");
    expect(input).not.toHaveProperty("crew");
    // A part left empty is left out, never sent as ""
    expect(input.cast).toEqual([{ name: "Henry Coxe", part: "Lead" }, { name: "Nkem Owoh" }]);
  });

  it("sends only what changed on an edit, a reordered list whole", () => {
    const reordered = { ...saved, cast: [saved.cast[1]!, saved.cast[0]!] };
    expect(toFilmInput(reordered, saved)).toEqual({
      cast: [{ name: "Nkem Owoh" }, { name: "Henry Coxe", part: "Lead" }],
    });
    expect(toFilmInput(saved, saved)).toEqual({});
  });

  it("clears a tagline and a year with null, and empties a list with []", () => {
    expect(toFilmInput({ ...saved, tagline: "", releaseYear: null, genres: [] }, saved)).toEqual({
      tagline: null,
      releaseYear: null,
      genres: [],
    });
  });

  it("reads the year as a number, and an empty one as not set", () => {
    expect(filmSchema.parse({ ...saved, releaseYear: "2025" }).releaseYear).toBe(2025);
    expect(filmSchema.parse({ ...saved, releaseYear: "" }).releaseYear).toBeNull();
    expect(filmSchema.safeParse({ ...saved, releaseYear: "1899" }).success).toBe(false);
  });

  it("takes any genre, but not the same one twice in a different case", () => {
    expect(
      filmSchema.parse({ ...saved, genres: ["Period Drama", "Nollywood Classic"] }).genres,
    ).toEqual(["Period Drama", "Nollywood Classic"]);
    expect(filmSchema.safeParse({ ...saved, genres: ["Drama", "drama"] }).success).toBe(false);
    expect(filmSchema.safeParse({ ...saved, genres: ["X"] }).success).toBe(false);
  });

  it("refuses details beyond the API's limits", () => {
    expect(filmSchema.safeParse({ ...saved, tagline: "x".repeat(151) }).success).toBe(false);
    expect(
      filmSchema.safeParse({
        ...saved,
        genres: ["Action", "Drama", "War", "Epic", "Crime", "Horror"],
      }).success,
    ).toBe(false);
    expect(filmSchema.safeParse({ ...saved, cast: [{ name: "  ", part: "" }] }).success).toBe(
      false,
    );
  });
});

describe("the expected premiere", () => {
  it("never goes with a new draft, moves on an edit, and clears as null", () => {
    expect(toFilmInput({ ...saved, expectedPremiereDate: "2027-01-20" })).not.toHaveProperty(
      "expectedPremiereDate",
    );
    expect(toFilmInput({ ...saved, expectedPremiereDate: "2027-02-14" }, saved)).toEqual({
      expectedPremiereDate: "2027-02-14",
    });
    const dated = { ...saved, expectedPremiereDate: "2027-02-14" };
    expect(toFilmInput({ ...dated, expectedPremiereDate: "" }, dated)).toEqual({
      expectedPremiereDate: null,
    });
  });
});

describe("producer and distributor", () => {
  it("needs one of the two, and says so under both", () => {
    const neither = filmSchema.safeParse({ ...saved, producerName: " ", distributorName: "" });
    expect(neither.success).toBe(false);
    expect(neither.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "producerName",
      "distributorName",
    ]);
    expect(
      filmSchema.safeParse({ ...saved, producerName: "", distributorName: "Silverbird" }).success,
    ).toBe(true);
  });

  it("sends an emptied one as null, and leaves an empty one out of a new film", () => {
    const distributed = { ...saved, producerName: "", distributorName: "Silverbird" };
    expect(toFilmInput(distributed, saved)).toEqual({
      producerName: null,
      distributorName: "Silverbird",
    });
    const created = toFilmInput(distributed);
    expect(created).not.toHaveProperty("producerName");
    expect(created.distributorName).toBe("Silverbird");
  });

  it("puts the API's refusal under the producer", () => {
    expect(apiFieldErrors(["Give the film's producer, its distributor, or both."]).fields).toEqual([
      { field: "producerName", message: "Give the film's producer, its distributor, or both." },
    ]);
  });
});

describe("the API's refusals", () => {
  it("puts each message under the field it names, and the rest in the alert", () => {
    expect(
      apiFieldErrors([
        "tagline must be shorter than or equal to 150 characters",
        "cast.3.name should not be empty",
        "Each genre must be one of: Action, Adventure",
        "releaseYear must be a year from 1900 to next year.",
        "Something else went wrong",
      ]),
    ).toEqual({
      fields: [
        { field: "tagline", message: "tagline must be shorter than or equal to 150 characters" },
        { field: "cast.3.name", message: "cast.3.name should not be empty" },
        { field: "genres", message: "Each genre must be one of: Action, Adventure" },
        { field: "releaseYear", message: "releaseYear must be a year from 1900 to next year." },
      ],
      other: ["Something else went wrong"],
    });
  });
});

describe("pasting a list", () => {
  it("reads a cast as Name - Part, the part optional, any dash, hyphenated names whole", () => {
    const { rows, problems } = parseCast(
      [
        "Henry Coxe – English documentary photographer (lead) ",
        "Ini Dima-Okojie - Female lead",
        "",
        "Nkem Owoh",
        "Christian Peters - ",
      ].join("\n"),
    );
    expect(problems).toEqual([]);
    expect(rows).toEqual([
      { name: "Henry Coxe", part: "English documentary photographer (lead)" },
      { name: "Ini Dima-Okojie", part: "Female lead" },
      { name: "Nkem Owoh", part: "" },
      // A trailing dash with no part
      { name: "Christian Peters", part: "" },
    ]);
  });

  it("reads a crew as Role: Name, several names to one role, and points out other lines", () => {
    const { rows, problems } = parseCrew(
      [
        "Director: Ifan Ifeanyi Michael",
        "Producer: Kelechi Freeman Ukadike, Melvin Oduah",
        "Kulanen Ikyo",
        ": Nobody",
      ].join("\n"),
    );
    expect(rows).toEqual([
      { role: "Director", name: "Ifan Ifeanyi Michael" },
      { role: "Producer", name: "Kelechi Freeman Ukadike" },
      { role: "Producer", name: "Melvin Oduah" },
    ]);
    expect(problems).toEqual([
      { line: 3, text: "Kulanen Ikyo" },
      { line: 4, text: ": Nobody" },
    ]);
  });
});
