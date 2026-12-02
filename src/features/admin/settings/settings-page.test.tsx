import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, ErrorCode } from "@/api";
import type { NumberSetting, Setting } from "@/api/admin/settings-schemas";

import { SettingsPage, groupSettings, groupTitle, numberProblem } from "./settings-page";

const common = {
  description: "…",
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

const mutateAsync = vi.fn();
vi.mock(import("@/api/admin/settings-api"), async (original) => ({
  ...(await original()),
  // Only what the page uses of each hook
  useSettings: () =>
    ({ isPending: false, isError: false, data: settings, refetch: vi.fn() }) as never,
  useUpdateSetting: () => ({ mutateAsync }) as never,
}));

afterEach(() => vi.clearAllMocks());

describe("finance and compliance settings", () => {
  it("groups the API's settings in its order, naming a group it doesn't know too", () => {
    expect(groupSettings(settings).map(([group, items]) => [group, items.length])).toEqual([
      ["tax", 2],
      ["pricing", 1],
    ]);
    expect(groupTitle("tax")).toBe("Tax");
    expect(groupTitle("levy")).toBe("Levy");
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
