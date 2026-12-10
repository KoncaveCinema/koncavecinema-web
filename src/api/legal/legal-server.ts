import "server-only";

import { z } from "zod";

import { cachedRead } from "../cached-read";
import { httpServer } from "../http-server";

/*
 * Where members send complaints and data protection requests (koncavecinema-api
 * src/compliance), set by the super admin in the compliance register, and the minimum age to sign
 * up, from the member settings. Public and cached for every
 * visitor (see cached-read.ts), so a change shows within about a minute.
 */

export const legalContactsSchema = z.object({
  /** The support address until the super admin sets one */
  complaintsEmail: z.string(),
  /** Null until named */
  dataProtectionOfficer: z
    .object({ name: z.string().nullable(), email: z.string().nullable() })
    .nullable(),
  /** The age a new member confirms being at least (sent back as confirmedMinimumAge) */
  minimumAge: z.number().int(),
});
export type LegalContacts = z.infer<typeof legalContactsSchema>;

/** GET /legal/contacts. Null means the API couldn't be read */
export async function readLegalContacts(): Promise<LegalContacts | null> {
  "use cache";
  return cachedRead("Legal contacts", async () =>
    legalContactsSchema.parse(await httpServer({ url: "/legal/contacts" })),
  );
}
