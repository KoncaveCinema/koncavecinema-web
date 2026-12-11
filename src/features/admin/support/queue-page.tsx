"use client";

import { cn } from "cn";
import { Inbox } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import { DataTable, type Column } from "@/components/data-table/data-table";
import { PageHeader } from "@/components/console/page-header";
import { Panel } from "@/components/console/panel";
import { OptionSelect } from "@/components/console/pickers";
import { UrlSearch, useSearchParam } from "@/components/console/url-controls";
import { usePagination } from "@/hooks/use-pagination";
import { formatLagosDateTime } from "@/lib/format";

import { useSupportCategories, useSupportQueue } from "@/api/support/support-api";
import {
  SUPPORT_CATEGORIES,
  SUPPORT_STATUSES,
  type StaffSupportListItem,
} from "@/api/support/support-schemas";
import { STAFF_STATUS_LABELS, STATUS_TONES } from "@/features/support/requests/labels";
import { useStaffSignedIn } from "../require-staff";

/** "active" (open, in progress, awaiting the member) is the queue's default; "all" asks for any */
const STATUS_FILTERS = ["active", ...SUPPORT_STATUSES, "all"] as const;
const ASSIGNEES = ["me", "unassigned"] as const;

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  ...SUPPORT_STATUSES.map((status) => ({ value: status, label: STAFF_STATUS_LABELS[status] })),
  { value: "all", label: "All requests" },
];

/** The queue's rows: one awaiting a reply is marked, so it stands out in a long list */
const COLUMNS: Column<StaffSupportListItem>[] = [
  {
    id: "request",
    header: "Request",
    cell: (request) => (
      <span className="min-w-0">
        <span className="flex items-center gap-2">
          {request.awaitingStaff && (
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brand" />
          )}
          <span className="truncate font-semibold">{request.subject}</span>
        </span>
        <span className="block truncate text-xs font-normal text-white/55">
          <span className="font-mono">{request.reference}</span> · {request.categoryLabel}
          {request.awaitingStaff && <span className="text-brand-text"> · Needs a reply</span>}
        </span>
      </span>
    ),
  },
  {
    id: "member",
    header: "Member",
    cell: (request) => (
      <span className="min-w-0">
        <span className="block truncate">
          {request.member.publicScreenAlias ?? "No screen alias"}
        </span>
        <span className="block truncate text-xs text-white/55">{request.member.email}</span>
      </span>
    ),
  },
  {
    id: "status",
    header: "Status",
    cell: (request) => (
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
          STATUS_TONES[request.status],
        )}
      >
        {STAFF_STATUS_LABELS[request.status]}
      </span>
    ),
  },
  {
    id: "assignee",
    header: "Assigned to",
    hideOnMobile: true,
    cell: (request) =>
      request.assignee ? (
        <span className="truncate text-white/70">{request.assignee.email}</span>
      ) : (
        <span className="text-white/55">Nobody</span>
      ),
  },
  {
    id: "activity",
    header: "Last message",
    hideOnMobile: true,
    cell: (request) => (
      <span className="whitespace-nowrap text-white/60">
        {formatLagosDateTime(request.lastMessageAt)}
      </span>
    ),
  },
];

/**
 * /admin/support: members' requests, active ones oldest first so nobody waits longest, found by
 * status, kind, who has it, or a reference, email or alias.
 */
export function SupportQueuePage() {
  const [q, setQ] = useSearchParam();
  const [status, setStatus] = useQueryState(
    "status",
    parseAsStringLiteral(STATUS_FILTERS).withDefault("active"),
  );
  const [category, setCategory] = useQueryState(
    "category",
    parseAsStringLiteral(SUPPORT_CATEGORIES),
  );
  const [assignee, setAssignee] = useQueryState("assignee", parseAsStringLiteral(ASSIGNEES));
  const pagination = usePagination();
  const categories = useSupportCategories();
  const queue = useSupportQueue(
    {
      status: status === "all" ? undefined : status,
      category: category ?? undefined,
      assignee: assignee ?? undefined,
      q: q || undefined,
      ...pagination.query,
    },
    useStaffSignedIn(),
  );
  const filtered = Boolean(q || category || assignee || status !== "active");

  return (
    <>
      <PageHeader
        eyebrow="Support"
        title="Requests"
        description="What members have asked. Active requests are oldest first; replies are emailed to the member, staff notes are not."
      />
      <Panel flush>
        <div className="grid gap-3 border-b border-white/8 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_11rem_13rem_11rem]">
          <UrlSearch label="Search requests" placeholder="Reference, email or screen alias" />
          <OptionSelect
            label="Status"
            value={status}
            onChange={(next) => {
              void setStatus(next as (typeof STATUS_FILTERS)[number]);
              pagination.resetPage();
            }}
            options={STATUS_OPTIONS}
            className="h-10 rounded-full"
          />
          <OptionSelect
            label="Kind of request"
            value={category ?? ""}
            onChange={(next) => {
              void setCategory((next || null) as (typeof SUPPORT_CATEGORIES)[number] | null);
              pagination.resetPage();
            }}
            options={(categories.data ?? []).map((item) => ({
              value: item.value,
              label: item.label,
            }))}
            anyLabel="Every kind"
            className="h-10 rounded-full"
          />
          <OptionSelect
            label="Assigned to"
            value={assignee ?? ""}
            onChange={(next) => {
              void setAssignee((next || null) as (typeof ASSIGNEES)[number] | null);
              pagination.resetPage();
            }}
            options={[
              { value: "me", label: "Me" },
              { value: "unassigned", label: "Nobody" },
            ]}
            anyLabel="Anyone"
            className="h-10 rounded-full"
          />
        </div>
        <DataTable
          rows={queue.data?.items}
          columns={COLUMNS}
          rowKey={(request) => request.id}
          rowHref={(request) => `/admin/support/${request.id}`}
          isLoading={queue.isPending || queue.isPlaceholderData}
          error={queue.error}
          onRetry={() => void queue.refetch()}
          caption="Support requests"
          empty={{
            icon: Inbox,
            title: "No active requests",
            hint: "Nobody is waiting on support.",
          }}
          filtered={
            filtered
              ? {
                  title: "No request matches",
                  hint: "Try another status or kind, or part of the member's email.",
                  onClear: () => {
                    void setQ(null);
                    void setStatus(null);
                    void setCategory(null);
                    void setAssignee(null);
                  },
                }
              : undefined
          }
          pagination={{ meta: queue.data?.meta, state: pagination }}
        />
      </Panel>
    </>
  );
}
