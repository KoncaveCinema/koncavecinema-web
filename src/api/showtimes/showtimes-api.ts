import { useQuery } from "@tanstack/react-query";

import { dayKey, HOME_TIME_ZONE } from "@/lib/format";

import { http } from "../http";
import { pageSchema } from "../page-schema";
import { scheduleShowtimeSchema } from "./showtimes-schemas";

/*
 * Showtimes read in the browser, for choosers on signed-in pages (the support form's "move to").
 * Public pages read the schedule on the server instead (showtimes-server.ts).
 */

const OPEN_DAYS = 14;
const schedulePage = pageSchema(scheduleShowtimeSchema);

/** GET /showtimes for today and the next 13 Lagos days, still to start, soonest first */
export async function listOpenShowtimes(now: number) {
  const page = schedulePage.parse(
    await http({
      url: "/showtimes",
      params: {
        from: dayKey(now, HOME_TIME_ZONE),
        to: dayKey(now + (OPEN_DAYS - 1) * 86_400_000, HOME_TIME_ZONE),
        pageSize: 100,
      },
    }),
  );
  return page.items
    .filter((showtime) => Date.parse(showtime.startTime) > now)
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
}

export function useOpenShowtimes(enabled: boolean) {
  return useQuery({
    queryKey: ["/showtimes", { open: true }],
    queryFn: () => listOpenShowtimes(Date.now()),
    enabled,
    staleTime: 60_000,
  });
}
