"use client";

import { cn } from "cn";
import { ChevronRight, LifeBuoy, Plus } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/console/page-header";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { EmptyState, ErrorState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePagination } from "@/hooks/use-pagination";
import { useViewerTimeZone } from "@/hooks/use-now";

import { useMySupportRequests } from "@/api/support/support-api";
import { useSignedIn } from "@/features/auth/require-session";
import { STATUS_LABELS, STATUS_TONES, formatMoment } from "./labels";

const NEW_REQUEST = (
  <Button asChild>
    <Link href="/support/new">
      <Plus data-icon="inline-start" />
      New request
    </Link>
  </Button>
);

/** /support: the member's requests, latest activity first. Support emails link here. */
export function SupportRequestsPage() {
  const pagination = usePagination();
  const requests = useMySupportRequests(pagination.query, useSignedIn());
  const timeZone = useViewerTimeZone();

  return (
    <>
      <PageHeader
        eyebrow="Help"
        title="Support"
        description="Ask us about a pass, a payment, watching or your account. We reply here and by email."
        actions={NEW_REQUEST}
      />

      {requests.isPending ? (
        <div aria-busy="true" aria-label="Loading" className="space-y-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : requests.isError ? (
        <ErrorState title="Your requests couldn't load" onRetry={() => void requests.refetch()} />
      ) : requests.data.items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/12">
          <EmptyState
            icon={LifeBuoy}
            title="No requests yet"
            hint="When something isn't right, tell us here and follow our replies in one place."
            action={NEW_REQUEST}
          />
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {requests.data.items.map((request) => (
              <li key={request.id}>
                <Link
                  href={`/support/${request.id}`}
                  className="group flex items-center gap-4 rounded-2xl border border-white/8 bg-surface-1/60 p-5 transition-colors hover:border-white/20 hover:bg-white/3"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="truncate font-semibold">{request.subject}</span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          STATUS_TONES[request.status],
                        )}
                      >
                        {STATUS_LABELS[request.status]}
                      </span>
                    </span>
                    <span className="mt-1.5 block text-xs text-white/50">
                      <span className="font-mono">{request.reference}</span> ·{" "}
                      {request.categoryLabel} · Last message{" "}
                      {formatMoment(request.lastMessageAt, timeZone)}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-white/40 transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <DataTablePagination
            meta={requests.data.meta}
            pagination={pagination}
            className="mt-4 rounded-2xl border border-white/8"
          />
        </>
      )}
    </>
  );
}
