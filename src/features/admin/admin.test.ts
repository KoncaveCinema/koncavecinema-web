import { describe, expect, it } from "vitest";

import { toCsv } from "@/lib/csv";
import { fromLagosInputs, lagosInputs } from "@/lib/format";
import { browserSummary } from "@/lib/user-agent";
import { ApiError, ErrorCode } from "@/api";

import type { FeaturedPlacement } from "@/api/admin/featured-schemas";

import { auditActionLabel, auditSummary } from "./audit/actions";
import { refusal, showtimeChanges, suiteRefusal } from "./showtimes/showtime-dialog";
import { roomPrices } from "./showtimes/showtime-details-page";
import { hiddenText, moveInLineup } from "./featured/featured";
import { readinessGroups, readinessSummary } from "./films/film-details-page";
import { masterLocked } from "./films/media-panel";
import { filmSchema, posterProblem } from "./films/schemas";
import { shareRefusal } from "./films/film-form";
import { presetRange, rangeProblem, salesCsv } from "./money/sales";
import {
  compactNaira,
  monthLabel,
  thresholdScale,
  turnoverCsv,
  turnoverFilename,
} from "./money/turnover";

describe("sales ranges", () => {
  // Wednesday 4 November 2026, noon in Lagos
  const now = Date.parse("2026-11-04T11:00:00.000Z");

  it("counts presets back in Lagos days", () => {
    expect(presetRange("today", now)).toEqual({ from: "2026-11-04", to: "2026-11-04" });
    expect(presetRange("7d", now)).toEqual({ from: "2026-10-29", to: "2026-11-04" });
    expect(presetRange("month", now)).toEqual({ from: "2026-11-01", to: "2026-11-04" });
    expect(presetRange("last-month", now)).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(presetRange("last-month", Date.parse("2026-01-10T11:00:00Z"))).toEqual({
      from: "2025-12-01",
      to: "2025-12-31",
    });
  });

  it("refuses backwards and over-long ranges", () => {
    expect(rangeProblem("2026-11-04", "2026-11-01")).toMatch(/before/);
    expect(rangeProblem("2025-01-01", "2026-11-04")).toMatch(/366/);
    expect(rangeProblem("2026-01-01", "2026-12-31")).toBeNull();
  });
});

describe("the sales CSV", () => {
  it("quotes what needs quoting and ends with the total", () => {
    const csv = salesCsv({
      from: "2026-11-01",
      to: "2026-11-04",
      currency: "NGN",
      refunds: { count: 0, amount: 0 },
      totals: {
        payments: 2,
        gross: 10356.5,
        gatewayFees: 255.34,
        vat: 0,
        producerShare: 8500,
        platformShare: 1601.16,
        ticketsByTier: { INDIVIDUAL: 2, PUBLIC: 0, PRIVATE_5: 0, PRIVATE_10: 0 },
      },
      movies: [],
    });
    const lines = csv.replace("﻿", "").split("\r\n");
    expect(lines[0]).toMatch(/^Film,Showtime \(WAT\),Payments/);
    expect(lines.at(-1)).toBe(
      '"Total, 2026-11-01 to 2026-11-04",,2,2,0,0,0,10356.50,255.34,0.00,8500.00,1601.16',
    );
    expect(toCsv(["a"], [['say "hi"']])).toContain('"say ""hi"""');
  });
});

describe("console helpers", () => {
  it("checks a poster before it is sent", () => {
    expect(posterProblem({ type: "image/gif", size: 10 })).toMatch(/JPEG/);
    expect(posterProblem({ type: "image/webp", size: 6 * 1024 * 1024 })).toMatch(/5 MB/);
    expect(posterProblem({ type: "image/jpeg", size: 1024 })).toBeNull();
  });

  it("turns Lagos input times into the API's moment and back", () => {
    const iso = fromLagosInputs("2026-11-07", "19:00");
    expect(iso).toBe("2026-11-07T18:00:00.000Z");
    expect(lagosInputs(iso)).toEqual({ date: "2026-11-07", time: "19:00" });
  });

  it("summarises a browser in a few words", () => {
    expect(
      browserSummary(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      ),
    ).toBe("Safari on iPhone");
    expect(browserSummary("node")).toBe("Node.js");
    expect(
      browserSummary(
        "Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.22621.6133",
      ),
    ).toBe("PowerShell on Windows");
    expect(browserSummary(null)).toBe("Unknown browser");
  });
});

describe("a film's readiness", () => {
  const ready = {
    certified: false,
    masterAttached: false,
    trailer: false,
    posters: false,
    canAnnounce: false,
    canPublish: false,
  };

  it("asks for the trailer and posters to publish; the master to play; the certificate optionally", () => {
    const [publish, play, optional] = readinessGroups({ readiness: ready });
    expect(publish?.items.map((item) => item.label)).toEqual([
      "Trailer attached",
      "A poster, landscape or portrait",
    ]);
    expect(play?.items.map((item) => item.label)).toEqual(["Master video attached"]);
    expect(optional?.title).toBe("Optional");
    expect(optional?.items.map((item) => item.label)).toEqual(["NFVCB certificate"]);
  });

  it("says where the film stands, from the API's own rules", () => {
    expect(readinessSummary({ status: "DRAFT", readiness: ready })).toBe(
      "2 things to do before announcing or publishing.",
    );
    expect(readinessSummary({ status: "DRAFT", readiness: { ...ready, trailer: true } })).toBe(
      "1 thing to do before announcing or publishing.",
    );
    const artwork = {
      ...ready,
      trailer: true,
      posters: true,
      canAnnounce: true,
      canPublish: true,
    };
    expect(readinessSummary({ status: "DRAFT", readiness: artwork })).toBe(
      "Everything's in place. Announce it or publish it when you're ready.",
    );
    expect(readinessSummary({ status: "PUBLISHED", readiness: artwork })).toBe(
      "Published and on sale. Attach the master so screenings can play.",
    );
    expect(
      readinessSummary({ status: "PUBLISHED", readiness: { ...artwork, masterAttached: true } }),
    ).toBe("Published and on sale.");
  });

  it("lets a published film take its first master, then keeps it", () => {
    expect(masterLocked({ status: "DRAFT", readiness: { ...ready, masterAttached: true } })).toBe(
      false,
    );
    expect(masterLocked({ status: "PUBLISHED", readiness: ready })).toBe(false);
    expect(
      masterLocked({ status: "PUBLISHED", readiness: { ...ready, masterAttached: true } }),
    ).toBe(true);
  });
});

describe("featured films", () => {
  const placement = (overrides: Partial<FeaturedPlacement>): FeaturedPlacement => ({
    id: "fp1",
    position: 1,
    kind: "EVERYDAY",
    startsAt: "2026-11-20T23:00:00.000Z",
    endsAt: null,
    live: true,
    hiddenReason: null,
    film: { id: "f1", title: "Sade", status: "PUBLISHED", posterPortrait: "/p.jpg" },
    ...overrides,
  });

  it("says why a placement isn't on the home page", () => {
    expect(hiddenText(placement({}))).toBeNull();
    expect(hiddenText(placement({ live: false, hiddenReason: "NO_OPEN_SCREENING" }))).toBe(
      "Hidden: no screening open for booking",
    );
    expect(hiddenText(placement({ live: false, hiddenReason: "NOT_STARTED" }))).toMatch(
      /^Starts Sat 21 Nov/,
    );
  });

  it("moves a film one place in the lineup, and no further than its ends", () => {
    expect(moveInLineup(["a", "b", "c"], "c", -1)).toEqual(["a", "c", "b"]);
    expect(moveInLineup(["a", "b", "c"], "a", 1)).toEqual(["b", "a", "c"]);
    expect(moveInLineup(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
    expect(moveInLineup(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
  });
});

describe("audit actions", () => {
  it("keep the API's own words, in sentence case, for any action it adds later too", () => {
    expect(auditActionLabel("PASSWORD_CHECK_FAILED")).toBe("Password check failed");
    expect(auditActionLabel("PAYMENT_REQUIRES_REFUND")).toBe("Payment requires refund");
    expect(auditActionLabel("ADMIN_MOVIE_ANNOUNCED")).toBe("Movie announced");
    expect(auditActionLabel("KYC_OTP_DISPATCHED")).toBe("KYC OTP dispatched");
  });

  it("reads the chat moderation summary as counts, and nothing else", () => {
    const flagged = { showtimeId: "s1", flagged: { u1: 3, u2: 1 } };
    expect(auditSummary("CHAT_MODERATION_SUMMARY", flagged)).toBe(
      "4 filtered messages from 2 members",
    );
    expect(auditSummary("CHAT_MODERATION_SUMMARY", { flagged: { u1: 1 } })).toBe(
      "1 filtered message from 1 member",
    );
    expect(auditSummary("ADMIN_CHAT_SHADOW_BAN", flagged)).toBeNull();
  });

  it("reads a setting's change as the key, from and to, and the reason", () => {
    expect(auditActionLabel("ADMIN_SETTING_CHANGED")).toBe("Setting changed");
    const metadata = { key: "tax.vatRatePercent", from: 7.5, to: 10, reason: "Adviser's answer" };
    expect(auditSummary("ADMIN_SETTING_CHANGED", metadata)).toBe(
      "tax.vatRatePercent: 7.5 → 10 · Adviser's answer",
    );
  });

  it("reads an empty compliance value as not set", () => {
    const named = {
      key: "compliance.dpoEmail",
      from: null,
      to: "dpo@example.com",
      reason: "Named",
    };
    expect(auditSummary("ADMIN_SETTING_CHANGED", named)).toBe(
      "compliance.dpoEmail: Not set → dpo@example.com · Named",
    );
    const cleared = { key: "compliance.ndpcLevel", from: "EXTRA_HIGH", to: null, reason: "Lapsed" };
    expect(auditSummary("ADMIN_SETTING_CHANGED", cleared)).toBe(
      "compliance.ndpcLevel: EXTRA_HIGH → Not set · Lapsed",
    );
  });

  it("shows the API's own price range when a showtime's price is outside it", () => {
    const outside = new ApiError({
      status: 400,
      code: ErrorCode.PRICE_OUT_OF_RANGE,
      messages: ["Base ticket price must be between NGN 3000 and NGN 20000."],
    });
    expect(refusal(outside)).toBe("Base ticket price must be between NGN 3000 and NGN 20000.");
  });

  it("leaves a film's share empty to mean the default, and explains a share outside the range", () => {
    const film = {
      title: "Ember & Ash",
      synopsis: "A long enough synopsis for the form to accept it as written here.",
      durationMinutes: 118,
      ageRating: "PG",
      producerName: "Harmattan Pictures",
      distributorName: "",
      watermarkMode: "SUBTLE",
      tagline: "",
      expectedPremiereDate: "",
      releaseYear: "",
      genres: [],
      languages: [],
      cast: [],
      crew: [],
    };
    expect(filmSchema.parse({ ...film, producerRevenueSplit: "" }).producerRevenueSplit).toBe(
      undefined,
    );
    expect(filmSchema.parse({ ...film, producerRevenueSplit: "72.5" }).producerRevenueSplit).toBe(
      72.5,
    );
    expect(filmSchema.safeParse({ ...film, producerRevenueSplit: "72.555" }).success).toBe(false);

    const range = { min: 60, max: 90 };
    const silent = new ApiError({
      status: 400,
      code: ErrorCode.PRODUCER_SHARE_OUT_OF_RANGE,
      messages: [],
      details: range,
    });
    expect(shareRefusal(silent)).toBe("The producer's share must be between 60% and 90%.");
  });

  it("sends only what changed when editing a showtime, never an unchanged price", () => {
    const rooms = { publicPrice: 4000, suite5Price: null, suite10Price: 70000 };
    const showtime = { startTime: "2026-12-05T19:00:00.000Z", basePrice: 5000, ...rooms };
    // Moving a screening with paid passes: the same prices must stay out of the body
    expect(showtimeChanges(showtime, "2026-12-05T20:00:00.000Z", 5000, rooms)).toEqual({
      startTime: "2026-12-05T20:00:00.000Z",
    });
    expect(showtimeChanges(showtime, "2026-12-05T19:00:00.000Z", 6000, rooms)).toEqual({
      basePrice: 6000,
    });
    // The same instant written differently is no change
    expect(showtimeChanges(showtime, "2026-12-05T20:00:00+01:00", 5000, rooms)).toEqual({});
  });

  it("sends a new room price, and a cleared one as null to restore the default", () => {
    const showtime = {
      startTime: "2026-12-05T19:00:00.000Z",
      basePrice: 5000,
      publicPrice: 4000,
      suite5Price: null,
      suite10Price: 70000,
    };
    const edited = { publicPrice: null, suite5Price: 32000, suite10Price: 70000 };
    expect(showtimeChanges(showtime, showtime.startTime, 5000, edited)).toEqual({
      publicPrice: null,
      suite5Price: 32000,
    });
  });

  it("puts a suite below its minimum under that suite, with the API's minimum", () => {
    const below = new ApiError({
      status: 400,
      code: ErrorCode.SUITE_PRICE_BELOW_MINIMUM,
      messages: ["The suite of 10 must cost at least NGN 60000."],
      details: { tier: "PRIVATE_10", minimum: 60000 },
    });
    expect(suiteRefusal(below)).toEqual({
      tier: "PRIVATE_10",
      message: "The 10-seat suite can't cost less than ₦60,000.",
    });
    expect(suiteRefusal(new ApiError({ status: 400, code: "OTHER", messages: [] }))).toBe(null);
  });

  it("shows each room's price from the API, marking the defaults", () => {
    expect(
      roomPrices({
        currency: "NGN",
        publicPrice: 4000,
        suite5Price: null,
        suite10Price: 70000,
        effectivePrices: { INDIVIDUAL: 5000, PUBLIC: 4000, PRIVATE_5: 30000, PRIVATE_10: 70000 },
      }),
    ).toBe("₦5,000 Solo · Public Hall ₦4,000 · Suite of 5 ₦30,000 (default) · Suite of 10 ₦70,000");
  });
});

describe("turnover", () => {
  const month = (name: string, gross: number, refunds = { count: 0, amount: 0 }) => ({
    month: name,
    payments: gross > 0 ? 2 : 0,
    gross,
    vat: 0,
    gatewayFees: gross * 0.015,
    platformShare: gross * 0.15,
    producerShare: gross * 0.835,
    refunds,
  });
  const report = {
    currency: "NGN",
    months: [month("2026-11", 10000), month("2026-12", 5000.5, { count: 1, amount: 5000 })],
    last12Months: {
      from: "2025-12-03",
      to: "2026-12-03",
      gross: 85_000_000,
      alertAt: 80_000_000,
      reachedAlert: true,
      vatThreshold: 100_000_000,
    },
  };

  it("names months and short amounts", () => {
    expect(monthLabel("2026-12")).toBe("Dec 2026");
    expect(monthLabel("2027-01")).toBe("Jan 2027");
    expect(compactNaira(80_000_000)).toBe("₦80m");
    expect(compactNaira(1_250_000_000)).toBe("₦1.25bn");
    expect(compactNaira(450_000)).toBe("₦450k");
  });

  it("scales the bar to the VAT threshold, or to sales once they pass it", () => {
    expect(thresholdScale(report.last12Months)).toEqual({ gross: 0.85, alert: 0.8, threshold: 1 });
    const past = thresholdScale({ ...report.last12Months, gross: 125_000_000 });
    expect(past).toEqual({ gross: 1, alert: 0.64, threshold: 0.8 });
  });

  it("exports a row per month, oldest first, and the total", () => {
    const rows = turnoverCsv(report).replace("﻿", "").split("\r\n");
    expect(rows[0]).toBe(
      "Month,Payments,Gross (NGN),VAT,Gateway fees,Platform share,Producer share,Refunds due,Refunded amount",
    );
    expect(rows[1]).toMatch(/^2026-11,2,10000\.00,0\.00,150\.00,1500\.00,8350\.00,0,0\.00$/);
    expect(rows[2]).toMatch(/^2026-12,2,5000\.50,/);
    expect(rows[3]).toMatch(/^Total,4,15000\.50,.*,1,5000\.00$/);
    expect(turnoverFilename(report)).toBe("koncave-turnover-2026-11-to-2026-12.csv");
  });
});
