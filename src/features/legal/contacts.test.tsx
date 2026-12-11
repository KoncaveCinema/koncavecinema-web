import { describe, expect, it, vi } from "vitest";

import { SUPPORT_EMAIL } from "@/features/support/content";

import { complaintsEmail, privacyContact } from "./contacts";

const { readLegalContacts } = vi.hoisted(() => ({ readLegalContacts: vi.fn() }));
// The real module is server-only and cached; only the read is needed
vi.mock("@/api/legal/legal-server", () => ({ readLegalContacts }));

describe("legal contacts", () => {
  it("uses the complaints address the super admin set", async () => {
    readLegalContacts.mockResolvedValue({
      complaintsEmail: "complaints@koncavecinema.com",
      dataProtectionOfficer: null,
    });
    expect(await complaintsEmail()).toBe("complaints@koncavecinema.com");
  });

  it("falls back to the support address while the API can't be read", async () => {
    readLegalContacts.mockResolvedValue(null);
    expect(await complaintsEmail()).toBe(SUPPORT_EMAIL);
  });

  it("names the data protection officer once they have an address, the complaints one until then", async () => {
    readLegalContacts.mockResolvedValue({
      complaintsEmail: "complaints@koncavecinema.com",
      dataProtectionOfficer: { name: "Ada Obi", email: "dpo@koncavecinema.com" },
    });
    expect(await privacyContact()).toEqual({ name: "Ada Obi", email: "dpo@koncavecinema.com" });

    readLegalContacts.mockResolvedValue({
      complaintsEmail: "complaints@koncavecinema.com",
      dataProtectionOfficer: { name: "Ada Obi", email: null },
    });
    expect(await privacyContact()).toEqual({ name: null, email: "complaints@koncavecinema.com" });
  });
});
