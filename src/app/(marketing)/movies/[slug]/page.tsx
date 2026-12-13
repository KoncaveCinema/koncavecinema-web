import { ArrowDown, CalendarClock, ShieldCheck, Users } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { RatingBadge } from "@/components/cinema/badges";
import { ComingSoonDay, PremiereDay, ScreeningStatus } from "@/components/cinema/live-time";
import { ShareButton } from "@/components/cinema/share-button";
import { TrailerButton } from "@/components/cinema/trailer-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CastList } from "@/features/catalog/cast-list";
import { FilmBackdrop } from "@/features/catalog/film-backdrop";
import {
  crewByRole,
  filmFacts,
  movieStructuredData,
  synopsisParagraphs,
} from "@/features/catalog/film-credits";
import { FilmShowtimes } from "@/features/catalog/film-showtimes";
import { FilmTile } from "@/features/catalog/film-tile";
import { getAllFilms, getFilm, getNowShowing } from "@/features/catalog/queries";
import { creditLine, lowestPrice, sortedShowtimes } from "@/features/catalog/screening";
import { AUDITORIUMS } from "@/features/home/auditoriums/halls";
import { formatMoney, formatRuntime, ratingDescription, ratingLabel } from "@/lib/format";
import { jsonLd } from "@/lib/seo";
import { cn } from "@/lib/utils";

// Every known film is prerendered whole, so there is nothing to stream; a loading shell would
// also break the card-to-hero image morph and turn unknown films into soft 404s
export const instant = false;

export async function generateStaticParams() {
  const { films, announced } = await getAllFilms();
  const slugs = [...films, ...announced].map((film) => ({ slug: film.slug }));
  // Cache Components needs at least one param; an empty catalog renders the not-found page
  return slugs.length ? slugs : [{ slug: "none" }];
}

export async function generateMetadata({ params }: PageProps<"/movies/[slug]">): Promise<Metadata> {
  const film = await getFilm((await params).slug);
  if (film === "unavailable") return {};
  if (film === "missing") return { title: "Film not found" };
  return {
    title: film.title,
    description: film.synopsis,
    alternates: { canonical: `/movies/${film.slug}` },
    openGraph: {
      images: [{ url: film.posterLandscape || film.posterPortrait, alt: `${film.title} still` }],
    },
  };
}

/** The first sentence of the synopsis, as the logline under the title */
function logline(synopsis: string): string {
  return synopsis.split(/(?<=[.!?])\s+/)[0] ?? synopsis;
}

/** The crew by role, as `crewByRole` groups it */
function CrewList({
  crew,
  className,
}: {
  crew: ReturnType<typeof crewByRole>;
  className?: string;
}) {
  return (
    <dl className={cn("space-y-4", className)}>
      {crew.map((credit) => (
        <div key={credit.role}>
          <dt className="text-[0.8125rem] text-white/65">{credit.role}</dt>
          <dd className="mt-1 text-[0.9375rem] leading-snug">{credit.names.join(", ")}</dd>
        </div>
      ))}
    </dl>
  );
}

const eyebrow =
  "flex items-center gap-3 text-[0.7rem] font-bold tracking-[0.32em] text-brand-text uppercase";

export default async function FilmPage({ params }: PageProps<"/movies/[slug]">) {
  const film = await getFilm((await params).slug);
  // An outage is not a missing film: no 404, so search engines keep the page
  if (film === "unavailable") {
    return (
      <p className="mx-auto mt-32 mb-24 max-w-lg rounded-3xl border border-dashed border-white/12 p-10 text-center text-muted-foreground">
        We couldn&rsquo;t load this film. Please refresh in a moment.
      </p>
    );
  }
  if (film === "missing") notFound();

  const { films } = await getNowShowing();
  // Announced, not yet bookable: no screenings, no prices
  const comingSoon = film.status === "COMING_SOON";
  const next = sortedShowtimes(film)[0];
  const price = film.priceFrom;
  const short = logline(film.synopsis);
  // Under the title: the film's tagline, or else the synopsis's first sentence
  const lead = film.tagline ?? short;
  // The story section only when the synopsis says more than the line above
  const moreStory = film.tagline !== null || film.synopsis.trim() !== short.trim();
  const crew = crewByRole(film.crew);
  const others = films.filter((item) => item.id !== film.id).slice(0, 8);

  const information = [
    ...(film.releaseYear ? [{ term: "Release year", detail: String(film.releaseYear) }] : []),
    { term: "Runtime", detail: formatRuntime(film.durationMinutes) },
    {
      term: "Classification",
      detail: `${ratingLabel(film.ageRating)} · ${ratingDescription(film.ageRating)}`,
    },
    ...(film.producerName ? [{ term: "Produced by", detail: film.producerName }] : []),
    ...(film.distributorName ? [{ term: "Distributed by", detail: film.distributorName }] : []),
    ...(film.genres.length ? [{ term: "Genres", detail: film.genres.join(", ") }] : []),
    ...(film.languages.length ? [{ term: "Languages", detail: film.languages.join(", ") }] : []),
    {
      term: "Showtimes",
      detail: comingSoon ? (
        <ComingSoonDay day={film.expectedPremiereDate} />
      ) : (
        `${film.showtimeCount} scheduled`
      ),
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        // Escaped by jsonLd(), so catalog text cannot break out of the script
        dangerouslySetInnerHTML={{ __html: jsonLd(movieStructuredData(film)) }}
      />
      <FilmBackdrop
        slug={film.slug}
        landscape={film.posterLandscape}
        portrait={film.posterPortrait}
        title={film.title}
      >
        <div className="max-w-2xl">
          <div className="flex animate-rise flex-wrap items-center gap-2.5">
            {next && <ScreeningStatus startTime={next.startTime} endTime={next.endTime} />}
            {comingSoon && (
              <span className="inline-flex h-7 items-center rounded-full border border-white/12 bg-black/55 px-3 text-xs font-semibold tracking-wide backdrop-blur-md">
                Coming soon
                {film.expectedPremiereDate && (
                  <>
                    {" · "}
                    <PremiereDay day={film.expectedPremiereDate} />
                  </>
                )}
              </span>
            )}
            <RatingBadge rating={film.ageRating} />
            {film.genres.map((genre) => (
              <Badge
                key={genre}
                variant="outline"
                className="h-7 rounded-full border-white/12 bg-black/55 px-3 text-white/85 backdrop-blur-md"
              >
                {genre}
              </Badge>
            ))}
          </div>
          <h1
            className={cn(
              "mt-5 animate-rise font-display font-black text-balance uppercase [animation-delay:80ms]",
              film.title.length > 16
                ? "text-[clamp(2.25rem,4.6vw,4rem)]/[0.95]"
                : "text-[clamp(2.75rem,6vw,5.25rem)]/[0.92]",
            )}
          >
            {film.title}
          </h1>
          <p className="mt-4 flex animate-rise flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-white/60 [animation-delay:140ms]">
            {filmFacts(film).map((fact, index) => (
              <span key={fact} className="contents">
                {index > 0 && (
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                )}
                <span>{fact}</span>
              </span>
            ))}
          </p>
          <p className="mt-5 max-w-xl animate-rise text-lg leading-relaxed text-pretty text-white/85 [animation-delay:200ms]">
            {lead}
          </p>
          <div className="mt-8 flex animate-rise flex-wrap items-center gap-3 [animation-delay:260ms]">
            {!comingSoon && (
              <Button asChild size="xl">
                <a href="#tickets">
                  Get tickets
                  {price && (
                    <span className="font-medium tabular-nums opacity-85">
                      · from {formatMoney(price.amount, price.currency)}
                    </span>
                  )}
                  <ArrowDown data-icon="inline-end" />
                </a>
              </Button>
            )}
            {film.trailerUrl && (
              <TrailerButton src={film.trailerUrl} title={film.title} slug={film.slug} />
            )}
            <ShareButton title={film.title} path={`/movies/${film.slug}`} />
          </div>
        </div>
      </FilmBackdrop>

      <div className="mx-auto max-w-360 space-y-24 px-5 pt-10 pb-24 sm:space-y-28 sm:px-8 sm:pt-14 sm:pb-32 lg:px-16">
        {/* Tickets: times visible without a click */}
        <section
          id="tickets"
          aria-labelledby="tickets-title"
          className="grid scroll-mt-24 gap-12 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-16"
        >
          <div className="min-w-0">
            <p className={eyebrow}>
              <span aria-hidden="true" className="h-px w-6 bg-brand" />
              Tickets
            </p>
            <h2
              id="tickets-title"
              className="mt-4 mb-8 font-display text-3xl leading-tight font-extrabold sm:text-4xl"
            >
              {comingSoon ? "Coming soon" : "Pick a showtime"}
            </h2>
            {comingSoon ? (
              <div className="flex items-center gap-4 rounded-2xl border border-dashed border-white/12 p-8 text-muted-foreground">
                <CalendarClock className="size-6 shrink-0 text-white/40" aria-hidden="true" />
                <p>
                  {film.expectedPremiereDate ? (
                    <>
                      Expected to premiere on <PremiereDay day={film.expectedPremiereDate} />.
                      Screenings will be announced soon.
                    </>
                  ) : (
                    "Screenings will be announced soon."
                  )}
                </p>
              </div>
            ) : (
              <FilmShowtimes slug={film.slug} showtimes={film.showtimes} />
            )}
          </div>

          <aside aria-labelledby="rooms-title" className="lg:pt-16">
            <h3
              id="rooms-title"
              className="text-[0.7rem] font-bold tracking-[0.28em] text-white/55 uppercase"
            >
              Ways to watch this film
            </h3>
            <ul className="mt-4 divide-y divide-white/8 border-y border-white/8">
              {AUDITORIUMS.map((hall) => {
                const from = comingSoon ? null : lowestPrice(film.showtimes, hall.tier);
                return (
                  <li key={hall.tier} className="flex items-center gap-4 py-3.5">
                    <div className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-lg">
                      <Image src={hall.image} alt="" fill sizes="5rem" className="object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{hall.kind}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/50">
                        <Users className="size-3" />
                        {hall.seats}
                      </p>
                    </div>
                    {from && (
                      <p className="text-right text-xs text-white/50 tabular-nums">
                        from
                        <span className="block text-sm font-semibold text-foreground">
                          {formatMoney(from.amount, from.currency)}
                        </span>
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-white/55">
              {comingSoon
                ? "Choose your room once screenings are announced."
                : "Choose your room after picking a time. Prices include all fees."}
            </p>
          </aside>
        </section>

        {/* About */}
        <section
          aria-labelledby="about-title"
          className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-16"
        >
          <div className="max-w-2xl">
            <p className={eyebrow}>
              <span aria-hidden="true" className="h-px w-6 bg-brand" />
              About the film
            </p>
            <h2
              id="about-title"
              className="mt-4 font-display text-3xl leading-tight font-extrabold sm:text-4xl"
            >
              {moreStory ? "The story" : "Behind the premiere"}
            </h2>
            {moreStory ? (
              <div className="mt-6 space-y-4 text-lg leading-relaxed text-pretty text-white/75">
                {synopsisParagraphs(film.synopsis).map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            ) : (
              <p className="mt-6 text-lg leading-relaxed text-pretty text-white/75">
                {creditLine(film)}, premiering on Koncave at scheduled showtimes in public halls and
                private suites.
              </p>
            )}
            <p className="mt-8 flex items-start gap-3 text-sm text-white/55">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-lobby" />
              Officially licensed. Every ticket supports the people who made this film.
            </p>
          </div>
          <div>
            <h3 className="text-[0.7rem] font-bold tracking-[0.28em] text-white/55 uppercase">
              Information
            </h3>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-white/8 pt-5">
              {information.map((item) => (
                <div key={item.term}>
                  <dt className="text-xs text-white/55">{item.term}</dt>
                  <dd className="mt-1 text-sm leading-snug wrap-anywhere">{item.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Cast and crew, when the film has credits */}
        {(film.cast.length > 0 || crew.length > 0) && (
          <section
            aria-labelledby="credits-title"
            className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-16"
          >
            <div className="max-w-2xl">
              <p className={eyebrow}>
                <span aria-hidden="true" className="h-px w-6 bg-brand" />
                Cast and crew
              </p>
              <h2
                id="credits-title"
                className="mt-4 mb-8 font-display text-3xl leading-tight font-extrabold sm:text-4xl"
              >
                {film.cast.length > 0 ? "Starring" : "Made by"}
              </h2>
              {film.cast.length > 0 ? <CastList cast={film.cast} /> : <CrewList crew={crew} />}
            </div>
            {/* Beside the cast; without a cast, the crew is the section itself */}
            {film.cast.length > 0 && crew.length > 0 && (
              <div>
                <h3 className="text-[0.7rem] font-bold tracking-[0.28em] text-white/55 uppercase">
                  Crew
                </h3>
                <CrewList crew={crew} className="mt-4 border-t border-white/8 pt-5" />
              </div>
            )}
          </section>
        )}

        {/* More premieres */}
        {others.length > 0 && (
          <section aria-labelledby="more-title">
            <div className="flex items-end justify-between gap-6">
              <h2
                id="more-title"
                className="font-display text-2xl leading-tight font-extrabold sm:text-3xl"
              >
                More premieres
              </h2>
              <Link
                href="/movies"
                className="text-sm text-white/55 transition-colors hover:text-foreground"
              >
                All films
              </Link>
            </div>
            <ul className="-mx-5 mt-6 snap-rail gap-4 px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-4">
              {others.slice(0, 4).map((item) => (
                <li key={item.id} className="w-72 sm:w-auto">
                  <FilmTile film={item} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
