import type { CrewMember } from "@/api/movies/movies-schemas";
import { formatRuntime, ratingLabel } from "@/lib/format";
import { absoluteUrl } from "@/lib/seo";

import type { CatalogFilm, FilmDetail } from "./types";

/*
 * The film details (tagline, year, genres, languages, cast, crew) as the pages show them. Every
 * one may be unset on an older film: each helper leaves out what is missing, never shows a gap.
 */

/** Who brought the film, for one short line: the producer, or "Distributed by …" without one */
export function madeBy(film: {
  producerName: string | null;
  distributorName: string | null;
}): string | null {
  if (film.producerName) return film.producerName;
  return film.distributorName ? `Distributed by ${film.distributorName}` : null;
}

/** The line under a film's title: year · runtime · rating · producer, whichever are set */
export function filmFacts(film: CatalogFilm): string[] {
  return [
    film.releaseYear ? String(film.releaseYear) : null,
    formatRuntime(film.durationMinutes),
    `NFVCB ${ratingLabel(film.ageRating)}`,
    madeBy(film),
  ].filter((fact): fact is string => fact !== null);
}

/**
 * A card's short line: year · runtime · up to two genres. Without genres the producer keeps their
 * place, so an older film's card reads as it always has
 */
export function cardFacts(film: CatalogFilm): string[] {
  return [
    film.releaseYear ? String(film.releaseYear) : null,
    formatRuntime(film.durationMinutes),
    film.genres.length > 0 ? film.genres.slice(0, 2).join(", ") : madeBy(film),
  ].filter((fact): fact is string => fact !== null);
}

/** The synopsis as its paragraphs: every line break starts one (staff paste them that way), plain text */
export function synopsisParagraphs(synopsis: string): string[] {
  return synopsis
    .split(/\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

/** The crew by role, roles in the order they first appear; a person may hold several roles */
export function crewByRole(crew: CrewMember[]): { role: string; names: string[] }[] {
  const roles = new Map<string, string[]>();
  for (const { role, name } of crew) roles.set(role, [...(roles.get(role) ?? []), name]);
  return [...roles].map(([role, names]) => ({ role, names }));
}

/** schema.org Movie for search engines, with only the details that are set */
export function movieStructuredData(film: FilmDetail): object {
  const person = (name: string) => ({ "@type": "Person", name });
  const directors = film.crew.filter((credit) => credit.role === "Director");
  return {
    "@context": "https://schema.org",
    "@type": "Movie",
    name: film.title,
    description: film.tagline ?? film.synopsis,
    url: absoluteUrl(`/movies/${film.slug}`),
    image: film.posterLandscape || film.posterPortrait,
    duration: `PT${film.durationMinutes}M`,
    ...(film.releaseYear && { datePublished: String(film.releaseYear) }),
    ...(film.genres.length > 0 && { genre: film.genres }),
    ...(film.languages.length > 0 && { inLanguage: film.languages }),
    ...(directors.length > 0 && { director: directors.map((credit) => person(credit.name)) }),
    ...(film.cast.length > 0 && { actor: film.cast.map((credit) => person(credit.name)) }),
    ...(film.producerName && {
      productionCompany: { "@type": "Organization", name: film.producerName },
    }),
  };
}
