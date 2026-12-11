import type { Metadata } from "next";
import Link from "next/link";

import { COMPANY } from "@/features/legal/company";
import { ComplaintsEmail, minimumAge, PrivacyEmail } from "@/features/legal/contacts";
import { TERMS_UPDATED, type TocItem } from "@/features/legal/documents";
import { LegalPageShell } from "@/features/legal/page-shell";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "The agreement between you and Koncave Cinema: who can use it, passes, watching, community rules, changes to screenings and your rights.",
};

const TOC: TocItem[] = [
  { id: "who-can-use", title: "Who can use Koncave Cinema" },
  { id: "passes", title: "Passes" },
  { id: "watching", title: "Watching" },
  { id: "community-rules", title: "Community rules" },
  { id: "screening-changes", title: "Changes to screenings" },
  { id: "films-and-content", title: "Films and content" },
  { id: "our-responsibility", title: "Our responsibility to you" },
  { id: "ending-your-account", title: "Ending your account" },
  { id: "changes", title: "Changes to these terms" },
  { id: "law", title: "Law and disputes" },
  { id: "contact", title: "Contact" },
];

export default async function TermsPage() {
  const age = await minimumAge();
  const company = [
    COMPANY.legalName,
    COMPANY.rcNumber && ` (RC ${COMPANY.rcNumber})`,
    COMPANY.registeredAddress && `, ${COMPANY.registeredAddress}`,
    ", Nigeria",
  ]
    .filter(Boolean)
    .join("");
  return (
    <LegalPageShell
      title="Terms of Service"
      subtitle="The agreement between you and Koncave Cinema when you create an account, buy a pass or watch a screening."
      effectiveDate={TERMS_UPDATED}
      lastUpdated={TERMS_UPDATED}
      toc={TOC}
      activePath="/terms"
    >
      <p>
        These terms are an agreement between you and {company} (&ldquo;Koncave Cinema&rdquo;,
        &ldquo;we&rdquo;, &ldquo;us&rdquo;). They apply when you create an account, buy a pass or
        watch a screening on koncavecinema.com. By creating an account you agree to them, to our{" "}
        <Link href="/refunds">Refund Policy</Link> and to our{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <section id="who-can-use">
        <h2>Who can use Koncave Cinema</h2>
        <ul>
          <li>
            You must be{" "}
            <strong>{age ? `${age} or older` : "old enough to meet our minimum age"}</strong>; you
            confirm this when you sign up.
          </li>
          <li>
            You may have one account. Keep your password private; you are responsible for what
            happens on your account. You can turn on two-factor sign-in in Settings, and we
            recommend it.
          </li>
          <li>
            To join a <strong>Public Hall</strong> (where members chat together), you must also
            verify your phone number and legal name. Your legal name is never shown to other
            members; they see only your screen alias.
          </li>
        </ul>
      </section>

      <section id="passes">
        <h2>Passes</h2>
        <ul>
          <li>
            A pass lets you watch <strong>one scheduled screening</strong> of a film, at the time
            shown, on one device at a time. It is a personal licence to watch, not a purchase of the
            film.
          </li>
          <li>
            Pass types:
            <ul>
              <li>
                <strong>Individual Watch:</strong> you watch on your own.
              </li>
              <li>
                <strong>Public Hall:</strong> you watch with other members and can take part in the
                text chat.
              </li>
              <li>
                <strong>Private Suite:</strong> you buy seats for up to 5 or 10 people and invite
                your guests; you can talk by voice. As the host you are responsible for whom you
                invite.
              </li>
            </ul>
          </li>
          <li>
            <strong>Prices</strong> are in naira and include VAT where it applies. A payment
            processing fee is shown separately before you pay. The price you pay is fixed when you
            reserve.
          </li>
          <li>
            When you reserve, we hold your seat for <strong>10 minutes</strong> while you pay. If
            you do not pay in that time, the hold is released and you are not charged.
          </li>
          <li>
            Payments are processed by <strong>Paystack</strong>. We never see or store your card
            details.
          </li>
        </ul>
      </section>

      <section id="watching">
        <h2>Watching</h2>
        <ul>
          <li>
            The screening opens shortly before its start time and closes after it ends. A screening
            is a scheduled event: it cannot be paused for everyone, and it is not available
            afterwards.
          </li>
          <li>
            To protect the films, we:
            <ul>
              <li>allow one device per pass at a time;</li>
              <li>
                may ask you to confirm a sign-in with a code sent to your email if you appear to be
                watching from an unusual location;
              </li>
              <li>show a faint mark on the picture that identifies your viewing session.</li>
            </ul>
          </li>
          <li>
            <strong>You must not</strong> record, copy, screenshot, rebroadcast or share any film,
            or help anyone else do so. Doing so ends your access without a refund and may be
            reported to the film&rsquo;s owners and the authorities.
          </li>
          <li>
            You need a stable internet connection and a supported browser. We are not responsible
            for problems caused by your device, browser or internet connection.
          </li>
        </ul>
      </section>

      <section id="community-rules">
        <h2>Community rules (Public Halls and Private Suites)</h2>
        <p>Be respectful. In chat and voice you must not:</p>
        <ul>
          <li>harass, threaten or abuse anyone, or post hateful content;</li>
          <li>share phone numbers, links, adverts or other people&rsquo;s personal information;</li>
          <li>
            share spoilers in a way meant to ruin the film for others, or post anything unlawful.
          </li>
        </ul>
        <p>
          We may filter messages, and limit or remove your ability to chat or take part in rooms,{" "}
          <strong>with or without notice</strong>, when we believe these rules have been broken. A
          suite host can mute or remove a guest. To report a member or anything you saw, write to{" "}
          <ComplaintsEmail /> or use <Link href="/support/new">Get help</Link> on the site.
        </p>
      </section>

      <section id="screening-changes">
        <h2>Changes to screenings</h2>
        <p>
          We may need to change or cancel a screening, for example because of a technical failure or
          at the film owner&rsquo;s request. If we <strong>reschedule</strong>, we email you the new
          time. If we <strong>cancel</strong>, you get a full refund. See the{" "}
          <Link href="/refunds">Refund Policy</Link>.
        </p>
      </section>

      <section id="films-and-content">
        <h2>Films and content</h2>
        <p>
          The films belong to their producers and are shown under licence. The site, its design and
          the Koncave Cinema name belong to us. You may not copy or reuse them without permission.
          Where the National Film and Video Censors Board has given a film an age rating, we show
          it.
        </p>
      </section>

      <section id="our-responsibility">
        <h2>Our responsibility to you</h2>
        <ul>
          <li>
            We work to keep the service running, but cannot promise it will always be available or
            free of errors.
          </li>
          <li>
            If a screening fails because of a problem on our side, we will offer a refund or a place
            at another screening (see the <Link href="/refunds">Refund Policy</Link>).
          </li>
          <li>
            To the extent the law allows, we are not liable for indirect losses, and our total
            liability to you for any claim is limited to the amount you paid for the pass concerned.
            Nothing in these terms limits rights you have under Nigerian consumer protection law,
            including the Federal Competition and Consumer Protection Act.
          </li>
        </ul>
      </section>

      <section id="ending-your-account">
        <h2>Ending your account</h2>
        <p>
          You can delete your account in Settings once you have no upcoming screenings. We may
          suspend or close an account that breaks these terms, and will tell you why unless the law
          or an investigation prevents it.
        </p>
      </section>

      <section id="changes">
        <h2>Changes to these terms</h2>
        <p>
          We may update these terms. If a change is significant, we will tell you by email or on the
          site before it applies.
        </p>
      </section>

      <section id="law">
        <h2>Law and disputes</h2>
        <p>
          These terms are governed by the laws of the Federal Republic of Nigeria. If we cannot
          resolve a complaint with you directly, the courts of {COMPANY.courts} will decide it.
        </p>
      </section>

      <section id="contact">
        <h2>Contact</h2>
        <ul>
          <li>
            Help and refunds: <a href={`mailto:${COMPANY.supportEmail}`}>{COMPANY.supportEmail}</a>
          </li>
          <li>
            Complaints about members or content: <ComplaintsEmail />
          </li>
          <li>
            Privacy and your data: <PrivacyEmail />
          </li>
        </ul>
      </section>
    </LegalPageShell>
  );
}
