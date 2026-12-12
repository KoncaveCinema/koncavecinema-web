import { describe, expect, it } from "vitest";

import { formatLagosDate, formatLagosDateTime, formatMoney, formatPremiereDay } from "./format";

describe("console formats", () => {
  // 19:00 in Lagos (UTC+1)
  const iso = "2026-11-06T18:00:00.000Z";

  it("names Lagos time, whatever the viewer's zone", () => {
    expect(formatLagosDateTime(iso)).toBe("Fri 6 Nov, 7:00 pm WAT");
    expect(formatLagosDateTime(iso, { year: true })).toBe("Fri 6 Nov 2026, 7:00 pm WAT");
    expect(formatLagosDateTime(iso, { until: "2026-11-06T19:58:00.000Z" })).toBe(
      "Fri 6 Nov, 7:00 pm to 8:58 pm WAT",
    );
  });
  it("uses the Lagos calendar day near midnight", () => {
    // 23:30 UTC on the 6th is 00:30 on the 7th in Lagos
    expect(formatLagosDate("2026-11-06T23:30:00.000Z")).toBe("7 Nov 2026");
  });
  it("keeps kobo only where there is some", () => {
    expect(formatMoney(5000)).toBe("₦5,000");
    expect(formatMoney("1234.5")).toBe("₦1,234.50");
    // The processing fee adds kobo: shown as Paystack charges it
    expect(formatMoney(5177.67)).toBe("₦5,177.67");
  });
});

describe("a coming-soon film's expected premiere", () => {
  it("reads the day as it is, with the year only when it isn't this year in Lagos", () => {
    const midDecember2026 = Date.UTC(2026, 11, 12, 12);
    expect(formatPremiereDay("2026-12-31", midDecember2026)).toBe("31 December");
    expect(formatPremiereDay("2027-01-20", midDecember2026)).toBe("20 January 2027");
    // Before the page is interactive there is no clock to compare with
    expect(formatPremiereDay("2027-01-20", null)).toBe("20 January");
    // No timezone shift: the first of the month stays the first
    expect(formatPremiereDay("2027-03-01", Date.UTC(2027, 0, 1))).toBe("1 March");
  });
});
