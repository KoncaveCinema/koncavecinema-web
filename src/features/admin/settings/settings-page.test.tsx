import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, ErrorCode } from "@/api";
import type { NumberSetting, Setting, TextSetting } from "@/api/admin/settings-schemas";

import {
  SettingsPage,
  groupSettings,
  groupTitle,
  numberProblem,
  settingValueLabel,
  textProblem,
} from "./settings-page";

const common = {
  description: "…",
  inEffect: true,
  isDefault: true,
  updatedAt: null,
  updatedBy: null,
};
const vatRate: NumberSetting = {
  ...common,
  key: "tax.vatRatePercent",
  group: "tax",
  label: "VAT rate",
  type: "number",
  unit: "percent",
  min: 0,
  max: 50,
  decimals: 2,
  value: 7.5,
  defaultValue: 7.5,
};
const settings: Setting[] = [
  {
    ...common,
    key: "tax.vatEnabled",
    group: "tax",
    label: "Charge VAT",
    type: "boolean",
    value: false,
    defaultValue: false,
  },
  vatRate,
  {
    ...common,
    key: "pricing.basePriceMin",
    group: "pricing",
    label: "Lowest ticket price",
    type: "number",
    unit: "naira",
    min: 100,
    max: 1_000_000,
    decimals: 0,
    value: 2500,
    defaultValue: 2500,
  },
];
const dpoEmail: TextSetting = {
  ...common,
  key: "compliance.dpoEmail",
  group: "compliance",
  label: "Data protection officer email",
  type: "text",
  maxLength: 255,
  format: "email",
  value: null,
  defaultValue: null,
};
// The register first and payouts last, as a reply in another order would be
const register: Setting[] = [
  dpoEmail,
  {
    ...common,
    key: "compliance.ndpcRenewalDate",
    group: "compliance",
    label: "NDPC registration renewal",
    type: "date",
    remind: true,
    value: "2027-03-01",
    defaultValue: null,
  },
  {
    ...common,
    key: "compliance.ndpcLevel",
    group: "compliance",
    label: "NDPC registration level",
    type: "choice",
    options: [
      { value: "ORDINARY_HIGH", label: "Ordinary high level (over 200 people)" },
      { value: "EXTRA_HIGH", label: "Extra high level (over 1,000 people)" },
    ],
    value: "EXTRA_HIGH",
    defaultValue: null,
  },
];
const holdDays: NumberSetting = {
  ...common,
  key: "payouts.holdDays",
  group: "payouts",
  label: "Payout hold period",
  inEffect: false,
  type: "number",
  unit: "days",
  min: 0,
  max: 60,
  decimals: 0,
  value: 7,
  defaultValue: 7,
};
const payoutMethod: Setting = {
  ...common,
  key: "payouts.method",
  group: "payouts",
  label: "Payout method",
  inEffect: false,
  type: "choice",
  options: [
    { value: "ON_REQUEST", label: "On request, after the hold period" },
    { value: "SPLIT_PAYMENT", label: "At source, by Paystack split payment" },
  ],
  value: "ON_REQUEST",
  defaultValue: "ON_REQUEST",
};
const everything: Setting[] = [...register, ...settings, holdDays, payoutMethod];

const mutateAsync = vi.fn();
vi.mock(import("@/api/admin/settings-api"), async (original) => ({
  ...(await original()),
  // Only what the page uses of each hook
  useSettings: () =>
    ({ isPending: false, isError: false, data: everything, refetch: vi.fn() }) as never,
  useUpdateSetting: () => ({ mutateAsync }) as never,
}));

afterEach(() => vi.clearAllMocks());

describe("finance and compliance settings", () => {
  it("groups the settings in the page's order, a group it doesn't know last", () => {
    const levy = { ...holdDays, key: "levy.cinema", group: "levy" };
    const grouped = groupSettings([levy, ...everything]);
    expect(grouped.map(([group, items]) => [group, items.length])).toEqual([
      ["tax", 2],
      ["pricing", 1],
      ["payouts", 2],
      ["compliance", 3],
      ["levy", 1],
    ]);
    expect(groupTitle("compliance")).toBe("Compliance register");
    expect(groupTitle("levy")).toBe("Levy");
  });

  it("reads each kind of value as people do", () => {
    const [, renewal, level] = register as [Setting, Setting, Setting];
    expect(settingValueLabel(holdDays, 7)).toBe("7 days");
    expect(settingValueLabel(holdDays, 1)).toBe("1 day");
    // A unit the page has no word for still reads, singular for one
    const openRequests = { ...holdDays, unit: "requests" };
    expect(settingValueLabel(openRequests, 3)).toBe("3 requests");
    expect(settingValueLabel(openRequests, 1)).toBe("1 request");
    expect(groupTitle("support")).toBe("Support");
    expect(settingValueLabel(renewal, "2027-03-01")).toBe("1 Mar 2027");
    expect(settingValueLabel(level, "EXTRA_HIGH")).toBe("Extra high level (over 1,000 people)");
    expect(settingValueLabel(dpoEmail, null)).toBe("Not set");
    // A date not chosen yet, and one that isn't a day, never break the page
    expect(settingValueLabel(renewal, "")).toBe("Not set");
    expect(settingValueLabel(renewal, "soon")).toBe("soon");
    expect(numberProblem("61", holdDays)).toMatch(/between 0 and 60 days, in whole numbers/);
  });

  it("checks text against its length and, for an email, its form", () => {
    expect(textProblem("dpo@koncavecinema.com", dpoEmail)).toBeNull();
    expect(textProblem("", dpoEmail)).toBeNull();
    expect(textProblem("dpo at koncave", dpoEmail)).toMatch(/email address/);
    expect(textProblem("x".repeat(256), dpoEmail)).toMatch(/255 characters/);
  });

  it("marks a policy not applied yet, and the dates the super admins are reminded of", () => {
    render(<SettingsPage />);
    expect(screen.getByRole("heading", { name: "Compliance register" })).toBeInTheDocument();
    const hold = screen.getByLabelText("Payout hold period").closest("li")!;
    expect(hold).toHaveTextContent("Not applied yet");
    expect(screen.getAllByText("Not applied yet")).toHaveLength(2);
    expect(screen.getByText(/emailed 60, 30 and 7 days before/)).toBeInTheDocument();
  });

  it("saves an email trimmed, without the note about ticket prices", async () => {
    mutateAsync.mockResolvedValue({ ...dpoEmail, value: "dpo@koncavecinema.com" });
    render(<SettingsPage />);
    const field = screen.getByLabelText("Data protection officer email");
    const rowSave = () => within(field.closest("li")!).getByRole("button", { name: "Save" });
    fireEvent.change(field, { target: { value: "dpo at koncave" } });
    expect(rowSave()).toBeDisabled();
    expect(screen.getByText(/Enter an email address/)).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "  dpo@koncavecinema.com " } });
    expect(rowSave()).toBeEnabled();

    fireEvent.click(rowSave());
    expect(screen.queryByText(/Tickets already sold keep their price/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Reason (audit log only)"), {
      target: { value: "Named our officer" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save change" }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        key: "compliance.dpoEmail",
        value: "dpo@koncavecinema.com",
        reason: "Named our officer",
      }),
    );
  });

  it("clears a set choice by sending null, and offers no Clear for an empty one", async () => {
    mutateAsync.mockResolvedValue({ ...register[2], value: null });
    render(<SettingsPage />);
    expect(
      screen.getByLabelText("Data protection officer email").closest("li")!,
    ).not.toHaveTextContent("Clear");
    // A choice with a default always holds one of its options
    expect(
      within(screen.getByLabelText("Payout method").closest("li")!).queryByRole("button", {
        name: "Clear",
      }),
    ).not.toBeInTheDocument();
    const level = screen.getByLabelText("NDPC registration level").closest("li")!;
    fireEvent.click(within(level).getByRole("button", { name: "Clear" }));
    expect(screen.getByText("Clear NDPC registration level?")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Reason (audit log only)"), {
      target: { value: "Registration lapsed" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Clear it" }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        key: "compliance.ndpcLevel",
        value: null,
        reason: "Registration lapsed",
      }),
    );
  });

  it("holds a number to the setting's limits and decimal places", () => {
    expect(numberProblem("10", vatRate)).toBeNull();
    expect(numberProblem("7.25", vatRate)).toBeNull();
    expect(numberProblem("51", vatRate)).toMatch(/between 0% and 50%/);
    expect(numberProblem("7.125", vatRate)).toMatch(/up to 2 decimal places/);
    expect(numberProblem("ten", vatRate)).not.toBeNull();
  });

  it("saves a change only once it differs, with a reason, and sends the value and reason", async () => {
    mutateAsync.mockResolvedValue({ ...vatRate, value: 10 });
    render(<SettingsPage />);
    expect(screen.getByRole("heading", { name: "Tax" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pricing" })).toBeInTheDocument();

    const field = screen.getByLabelText("VAT rate");
    const row = field.closest("li")!;
    const save = () => row.querySelector("button")!;
    expect(save()).toBeDisabled();
    fireEvent.change(field, { target: { value: "60" } });
    expect(save()).toBeDisabled();
    fireEvent.change(field, { target: { value: "10" } });
    expect(save()).toBeEnabled();

    fireEvent.click(save());
    expect(screen.getByText(/Tickets already sold keep their price/)).toBeInTheDocument();
    const confirm = screen.getByRole("button", { name: "Save change" });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Reason (audit log only)"), {
      target: { value: "Adviser confirmed the new rate" },
    });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        key: "tax.vatRatePercent",
        value: 10,
        reason: "Adviser confirmed the new rate",
      }),
    );
  });

  it("shows the API's reason when a change contradicts another setting", async () => {
    mutateAsync.mockRejectedValue(
      new ApiError({
        status: 400,
        code: ErrorCode.SETTING_INVALID,
        messages: ["The lowest ticket price can't be above the highest."],
        details: { key: "pricing.basePriceMin" },
      }),
    );
    render(<SettingsPage />);
    const field = screen.getByLabelText("Lowest ticket price");
    fireEvent.change(field, { target: { value: "20000" } });
    fireEvent.click(field.closest("li")!.querySelector("button")!);
    fireEvent.change(screen.getByLabelText("Reason (audit log only)"), {
      target: { value: "Premium screenings" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save change" }));
    expect(
      await screen.findByText("The lowest ticket price can't be above the highest."),
    ).toBeInTheDocument();
  });
});
