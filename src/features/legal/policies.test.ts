import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { COMPANY, PROVIDERS, REFUNDS } from "./company";

const POLICIES = ["privacy", "refunds", "terms"].map((page) =>
  readFileSync(join(process.cwd(), "src", "app", "(marketing)", page, "page.tsx"), "utf8"),
);

describe("the policies", () => {
  it("publish none of the drafts' placeholders or notes for reviewers", () => {
    for (const source of POLICIES) {
      expect(source).not.toMatch(/\*\*\[|client to confirm|Draft for review|Web team|YYYY/i);
    }
    const values = [COMPANY, REFUNDS, ...PROVIDERS].flatMap((entry) => Object.values(entry));
    for (const value of values) expect(String(value)).not.toMatch(/\[|\]|TODO|TBC/);
  });
});
