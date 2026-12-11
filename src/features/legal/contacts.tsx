import { readLegalContacts } from "@/api/legal/legal-server";
import { SUPPORT_EMAIL } from "@/features/support/content";

/*
 * Where members report content or conduct, and the data protection officer, as the super admin
 * set them in the compliance register. Server Components on the cached read: the pages stay
 * static and follow a change within about a minute.
 */

/** The minimum age to sign up (members.minimumAge), or null while the API is away */
export async function minimumAge(): Promise<number | null> {
  return (await readLegalContacts())?.minimumAge ?? null;
}

/** The complaints address: the support address until one is set, or while the API is away */
export async function complaintsEmail(): Promise<string> {
  return (await readLegalContacts())?.complaintsEmail ?? SUPPORT_EMAIL;
}

/** The complaints address as a mailto link */
export async function ComplaintsEmail({ className }: { className?: string }) {
  const email = await complaintsEmail();
  return (
    <a href={`mailto:${email}`} className={className}>
      {email}
    </a>
  );
}

/**
 * Who answers about personal data: the named officer, or the complaints address until one is
 * named (an officer's name is shown only with their email).
 */
export async function privacyContact(): Promise<{ name: string | null; email: string }> {
  const contacts = await readLegalContacts();
  const officer = contacts?.dataProtectionOfficer;
  if (officer?.email) return { name: officer.name, email: officer.email };
  return { name: null, email: contacts?.complaintsEmail ?? SUPPORT_EMAIL };
}

/** "our data protection officer, Ada Obi, at dpo@…", or "us at complaints@…" until one is named */
export async function PrivacyContact() {
  const { name, email } = await privacyContact();
  const link = <a href={`mailto:${email}`}>{email}</a>;
  if (!name) return <>us at {link}</>;
  return (
    <>
      our data protection officer, {name}, at {link}
    </>
  );
}

/** The privacy address alone, as a mailto link */
export async function PrivacyEmail() {
  const { email } = await privacyContact();
  return <a href={`mailto:${email}`}>{email}</a>;
}
