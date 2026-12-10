import type { Metadata } from "next";
import Link from "next/link";

import { COMPANY, REFUNDS } from "@/features/legal/company";
import { TERMS_UPDATED, type TocItem } from "@/features/legal/documents";
import { LegalPageShell } from "@/features/legal/page-shell";

export const metadata: Metadata = {
  title: "Refund Policy",
  description:
    "When you get your money back for a Koncave Cinema pass: cancelled or moved screenings, asking before the start, faults on our side and payment problems.",
};

const TOC: TocItem[] = [
  { id: "we-cancel", title: "When we cancel a screening" },
  { id: "we-move", title: "When we move a screening" },
  { id: "you-cant-make-it", title: "If you can't make it" },
  { id: "our-fault", title: "If something goes wrong on our side" },
  { id: "no-refund", title: "When there is no refund" },
  { id: "payment-problems", title: "Payment problems" },
  { id: "how-paid", title: "How refunds are paid" },
  { id: "how-to-ask", title: "How to ask" },
];

export default function RefundPolicyPage() {
  return (
    <LegalPageShell
      title="Refund Policy"
      subtitle="When you get your money back for a pass, and how to ask."
      effectiveDate={TERMS_UPDATED}
      lastUpdated={TERMS_UPDATED}
      toc={TOC}
      activePath="/refunds"
    >
      <p>
        This policy explains when you get your money back for a pass. It is part of our{" "}
        <Link href="/terms">Terms of Service</Link>.
      </p>

      <section id="we-cancel">
        <h2>When we cancel a screening</h2>
        <p>
          If we cancel a screening, <strong>every pass is refunded in full</strong>, including the
          processing fee. You don&rsquo;t need to ask; we email you when the refund is on its way.
        </p>
      </section>

      <section id="we-move">
        <h2>When we move a screening</h2>
        <p>
          If we change a screening&rsquo;s time, we email you the new time. Your pass moves with it.
          If you can&rsquo;t make the new time, write to us{" "}
          <strong>before the new start time</strong> and we will refund you in full.
        </p>
      </section>

      <section id="you-cant-make-it">
        <h2>If you can&rsquo;t make it</h2>
        <p>You can ask for a refund, or to move to another screening, if:</p>
        <ul>
          <li>
            you ask at least <strong>{REFUNDS.cutoffMinutes} minutes</strong> before the screening
            starts; and
          </li>
          <li>you have not started watching on that pass.</li>
        </ul>
        <p>
          <strong>Amount:</strong>{" "}
          {REFUNDS.amount === "full"
            ? "the full price you paid."
            : "the price you paid, minus the payment processing fee."}
        </p>
        <p>
          <strong>Moving instead:</strong> we can move your pass to another screening with seats
          left, of the same pass type,{" "}
          {REFUNDS.move === "same-or-lower"
            ? "at the same or a lower price."
            : "paying any difference in price."}
        </p>
        <p>
          For a <strong>Private Suite</strong>, the host asks for the whole suite, and only before
          any guest has joined.
        </p>
      </section>

      <section id="our-fault">
        <h2>If something goes wrong on our side</h2>
        <p>
          If you couldn&rsquo;t watch because of a fault on our side (the film wouldn&rsquo;t play,
          or stopped and couldn&rsquo;t be resumed), tell us within <strong>48 hours</strong> of the
          screening. We will check our records and offer a refund or a place at another screening.
        </p>
      </section>

      <section id="no-refund">
        <h2>When there is no refund</h2>
        <ul>
          <li>After you have started watching, unless section 4 applies.</li>
          <li>If you miss the screening without asking us before the cutoff in section 3.</li>
          <li>
            If you can&rsquo;t watch because of your own device, browser or internet connection.
          </li>
          <li>
            If your access was ended for breaking the <Link href="/terms">Terms of Service</Link>{" "}
            (for example, recording a film).
          </li>
        </ul>
      </section>

      <section id="payment-problems">
        <h2>Payment problems</h2>
        <ul>
          <li>
            <strong>Charged but no pass, or charged twice:</strong> write to us with the payment
            reference from your receipt. We will confirm your pass or refund the extra payment in
            full.
          </li>
          <li>
            <strong>An unpaid hold</strong> is released after 10 minutes. You are not charged for
            it.
          </li>
        </ul>
      </section>

      <section id="how-paid">
        <h2>How refunds are paid</h2>
        <p>
          Refunds go back to the card or account you paid with, through Paystack. They usually show
          within <strong>3 to 7 business days</strong>, depending on your bank. We email you when we
          send it.
        </p>
      </section>

      <section id="how-to-ask">
        <h2>How to ask</h2>
        <p>
          Use <Link href="/support/new">Get help</Link> on the site, or write to{" "}
          <a href={`mailto:${COMPANY.supportEmail}`}>{COMPANY.supportEmail}</a> with your email
          address, the film and screening time, and your payment reference.
        </p>
        <p>
          This policy does not limit any rights you have under Nigerian consumer protection law.
        </p>
      </section>
    </LegalPageShell>
  );
}
