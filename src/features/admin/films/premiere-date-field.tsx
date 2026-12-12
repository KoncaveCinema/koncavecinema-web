// Client code without its own "use client": only client modules (the film page and form) import it.

import { startOfToday } from "date-fns";

import { DatePicker } from "@/components/console/pickers";
import { Button } from "@/components/ui/button";

/**
 * The day a coming-soon film is expected to premiere, from today on, or none for "date to be
 * announced". Display only: screenings are scheduled separately
 */
export function PremiereDateField({
  value,
  onChange,
}: {
  value: string;
  onChange: (day: string) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label
          htmlFor="expected-premiere"
          className="text-xs font-semibold tracking-wide text-white/80"
        >
          Expected premiere (optional)
        </label>
        {value && (
          <Button
            type="button"
            variant="link"
            size="xs"
            className="h-auto p-0"
            onClick={() => onChange("")}
          >
            Clear
          </Button>
        )}
      </div>
      <DatePicker
        id="expected-premiere"
        value={value}
        onChange={onChange}
        placeholder="Date to be announced"
        disabled={{ before: startOfToday() }}
        className="mt-2"
      />
      <p className="mt-1.5 text-xs text-white/55">
        Shown on the site as &ldquo;Coming soon · 20 January&rdquo;. It doesn&rsquo;t schedule any
        screenings.
      </p>
    </div>
  );
}
