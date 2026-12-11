import type { Metadata } from "next";
import Link from "next/link";

import { COMPANY, PROVIDERS } from "@/features/legal/company";
import { minimumAge, PrivacyContact, PrivacyEmail } from "@/features/legal/contacts";
import { TERMS_UPDATED, type TocItem } from "@/features/legal/documents";
import { LegalPageShell } from "@/features/legal/page-shell";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "What personal data Koncave Cinema collects, why, who it is shared with, how long it is kept and your rights under the Nigeria Data Protection Act.",
};

const TOC: TocItem[] = [
  { id: "what-we-collect", title: "What we collect, and why" },
  { id: "sharing", title: "Who we share it with" },
  { id: "retention", title: "How long we keep it" },
  { id: "cookies", title: "Cookies" },
  { id: "your-rights", title: "Your rights" },
  { id: "children", title: "Children" },
  { id: "changes", title: "Changes" },
  { id: "contact", title: "Contact" },
];

/** The minimum age is a setting, so its row is built per render */
const collected = (age: number | null) => [
  {
    what: "Email address, password, screen alias",
    why: "To create and secure your account and email you",
  },
  {
    what: "If you sign in with Google: your Google account ID and email",
    why: "To sign you in",
  },
  { what: "Your acceptance of the terms, and when", why: "To show what you agreed to" },
  {
    what: age
      ? `Your confirmation that you are ${age} or over, and when`
      : "Your confirmation that you meet the minimum age, and when",
    why: "To show you met the minimum age",
  },
  {
    what: "Two-factor sign-in, if you turn it on",
    why: "To protect your account (the secret is stored encrypted)",
  },
  {
    what: (
      <>
        <strong>Public Halls only:</strong> phone number and legal name
      </>
    ),
    why: "Identity check required for chat with other members",
  },
  {
    what: "Passes, payments (reference, amount, status)",
    why: "To sell and deliver your passes, refunds and tax records",
  },
  {
    what: "Viewing sessions: device, browser, IP address, approximate location from the IP address",
    why: "To allow one device at a time, detect account sharing and protect films",
  },
  { what: "Hall chat messages and suite voice", why: "Delivered live to the room (see below)" },
  { what: "Support requests and messages", why: "To answer you" },
  {
    what: "Sign-ins and security events (IP address, browser)",
    why: "To protect accounts and investigate misuse",
  },
];

export default async function PrivacyPolicyPage() {
  const age = await minimumAge();
  return (
    <LegalPageShell
      title="Privacy Policy"
      subtitle="What personal data we collect when you use Koncave Cinema, why, who it is shared with, how long it is kept and your rights."
      effectiveDate={TERMS_UPDATED}
      lastUpdated={TERMS_UPDATED}
      toc={TOC}
      activePath="/privacy"
    >
      <p>
        This policy explains what personal data {COMPANY.legalName} (&ldquo;we&rdquo;) collects when
        you use koncavecinema.com, why, who it is shared with, how long it is kept and your rights.
        We are the data controller under the Nigeria Data Protection Act 2023 (NDPA)
        {COMPANY.ndpcNumber
          ? `, registered with the Nigeria Data Protection Commission (${COMPANY.ndpcNumber}).`
          : "."}
      </p>

      <section id="what-we-collect">
        <h2>What we collect, and why</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">What</th>
              <th scope="col">Why</th>
            </tr>
          </thead>
          <tbody>
            {collected(age).map((row) => (
              <tr key={row.why}>
                <td>{row.what}</td>
                <td>{row.why}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p>
          <strong>How we protect the sensitive parts:</strong>
        </p>
        <ul>
          <li>
            Your <strong>password</strong> is stored only as a one-way hash.
          </li>
          <li>
            Your <strong>phone number</strong> is stored only as a one-way hash, used to stop one
            number verifying several accounts. We cannot read it back.
          </li>
          <li>
            Your <strong>legal name</strong> is stored encrypted. Staff can see it only in limited
            cases, and every view is recorded.
          </li>
          <li>
            <strong>Card details</strong> go straight to Paystack. We never see or store them.
          </li>
          <li>
            We work out your <strong>approximate location</strong> on our own servers from a
            downloaded IP database; your IP address is not sent to anyone else for this.
          </li>
        </ul>
        <p>
          <strong>Chat and voice:</strong> hall chat messages are delivered live. Only the latest
          messages are kept, for members who join late, and they are deleted when the
          screening&rsquo;s room closes; we keep <strong>no chat transcripts</strong>. Suite voice
          is <strong>not recorded</strong> by us. When you watch, a faint mark identifying your
          viewing session is shown on the picture to discourage recording.
        </p>
        <p>
          <strong>Legal basis:</strong> performing our contract with you (your account and passes);
          legal obligations (tax and payment records, identity checks for public chat); and our
          legitimate interest in keeping the service secure and the films protected.
        </p>
      </section>

      <section id="sharing">
        <h2>Who we share it with</h2>
        <p>
          We don&rsquo;t sell your data. We use service providers to run the service, each under
          contract and only for that purpose:
        </p>
        <table>
          <thead>
            <tr>
              <th scope="col">What they do for us</th>
              <th scope="col">Where the data is kept</th>
            </tr>
          </thead>
          <tbody>
            {PROVIDERS.map((provider) => (
              <tr key={provider.purpose}>
                <td>{provider.purpose}</td>
                <td>{provider.where}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Most of these keep data outside Nigeria. We transfer it only with the safeguards the NDPA
          requires, such as contractual protections with each provider. If you&rsquo;d like to know
          which companies we use, ask us at <PrivacyEmail />. We may also disclose data where the
          law requires it, for example to a court or regulator.
        </p>
        <p>
          If you sign in with Google, Google handles that sign-in under its own{" "}
          <a href="https://policies.google.com/privacy" rel="noopener noreferrer" target="_blank">
            privacy policy
          </a>
          . It tells us your Google account ID and email address, and nothing else.
        </p>
      </section>

      <section id="retention">
        <h2>How long we keep it</h2>
        <ul>
          <li>
            <strong>Your account:</strong> until you delete it.
          </li>
          <li>
            <strong>Payment and tax records:</strong> 6 years, as financial records.
          </li>
          <li>
            <strong>Security records</strong> (such as sign-ins and refunds): 6 years; routine
            activity logs (such as playback sessions): 12 months.
          </li>
          <li>
            <strong>Support requests:</strong> 24 months after they are closed.
          </li>
          <li>
            <strong>When you delete your account:</strong> your email, alias, phone hash, legal name
            and two-factor settings are erased straight away. Payment records stay for the period
            above, without your contact details.
          </li>
        </ul>
      </section>

      <section id="cookies">
        <h2>Cookies</h2>
        <p>
          We use one cookie, which keeps you signed in. It is strictly necessary and is not used for
          advertising. We use no analytics or advertising cookies. Your browser also keeps a few
          preferences and playback details on your device (such as a folded sidebar, a hidden chat
          and where playback reached), which never leave it. The{" "}
          <Link href="/cookies">Cookie Policy</Link> lists them.
        </p>
      </section>

      <section id="your-rights">
        <h2>Your rights</h2>
        <p>Under the NDPA you can ask us to:</p>
        <ul>
          <li>give you a copy of your data;</li>
          <li>correct it;</li>
          <li>delete it;</li>
          <li>stop or limit using it, or object to how we use it;</li>
          <li>give it to you in a format you can take elsewhere.</li>
        </ul>
        <p>
          Ask through <Link href="/support/new">Get help</Link> on the site (choose &ldquo;My
          personal data&rdquo;) or write to <PrivacyContact />. We reply within{" "}
          {COMPANY.dataRequestReplyDays} days. If you are not satisfied, you can complain to the
          Nigeria Data Protection Commission.
        </p>
      </section>

      <section id="children">
        <h2>Children</h2>
        <p>
          Koncave Cinema is for {age ? `people aged ${age} and over` : "adults"}. We don&rsquo;t
          knowingly collect data from anyone younger. If you believe a child has an account, tell us
          and we will delete it.
        </p>
      </section>

      <section id="changes">
        <h2>Changes</h2>
        <p>
          We may update this policy. We will tell you about significant changes by email or on the
          site before they apply.
        </p>
      </section>

      <section id="contact">
        <h2>Contact</h2>
        <p>
          {COMPANY.legalName}
          {COMPANY.registeredAddress && `, ${COMPANY.registeredAddress}`}. For anything about your
          personal data, write to <PrivacyContact />.
        </p>
      </section>
    </LegalPageShell>
  );
}
