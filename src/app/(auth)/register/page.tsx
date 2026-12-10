import type { Metadata } from "next";
import { Suspense } from "react";

import { readLegalContacts } from "@/api/legal/legal-server";
import { RegisterForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Create a Koncave Cinema account.",
};

export default async function RegisterPage() {
  // The age to confirm, as the super admin set it (cached, so the page stays static)
  const minimumAge = (await readLegalContacts())?.minimumAge ?? null;
  return (
    // The form reads the link (?next= or ?token=) in the browser
    <Suspense>
      <RegisterForm minimumAge={minimumAge} />
    </Suspense>
  );
}
