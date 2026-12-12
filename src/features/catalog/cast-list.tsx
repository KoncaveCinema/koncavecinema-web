"use client";

import { useState } from "react";

import type { CastMember } from "@/api/movies/movies-schemas";
import { Button } from "@/components/ui/button";

/** How many credits show before "Show all" */
const FIRST = 10;

/** A film's cast in billing order, each with the part they play when it's credited */
export function CastList({ cast }: { cast: CastMember[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? cast : cast.slice(0, FIRST);
  return (
    <div>
      <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {shown.map((credit, index) => (
          <li key={`${credit.name}-${index}`}>
            <p className="font-semibold text-pretty">{credit.name}</p>
            {credit.part && (
              <p className="mt-0.5 text-sm text-pretty text-white/60">{credit.part}</p>
            )}
          </li>
        ))}
      </ul>
      {cast.length > FIRST && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-6"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all ? "Show fewer" : `Show all (${cast.length})`}
        </Button>
      )}
    </div>
  );
}
