import { readLegalContacts } from "@/api/legal/legal-server";
import { SUPPORT_EMAIL } from "@/features/support/content";

/*
 * Where members report content or conduct, and the data protection officer, as the super admin
 * set them in the compliance register. Server Components on the cached read: the pages stay
 * static and follow a change within about a minute.
 */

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

/** The named data protection officer for the privacy policy; nothing until one is named */
export async function DataProtectionOfficer() {
  const officer = (await readLegalContacts())?.dataProtectionOfficer;
  if (!officer) return null;
  return (
    <div className="not-prose my-6 rounded-2xl border border-white/10 bg-surface-1/60 p-6">
      <p className="text-sm font-semibold text-foreground">Data Protection Officer</p>
      {officer.name && <p className="mt-2 text-sm text-muted-foreground">{officer.name}</p>}
      {officer.email && (
        <a
          href={`mailto:${officer.email}`}
          className="mt-4 inline-block text-xs font-semibold text-brand hover:underline"
        >
          {officer.email}
        </a>
      )}
    </div>
  );
}
