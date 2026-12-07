import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { http } from "../http";
import {
  memberSupportPageSchema,
  memberSupportRequestSchema,
  staffSupportPageSchema,
  staffSupportRequestSchema,
  supportCategoryInfoSchema,
  type SupportCategory,
  type SupportStatus,
} from "./support-schemas";

/*
 * Support requests (koncavecinema-api src/support): the member's own and the staff queue, each
 * parsing its reply, and their hooks.
 */

export interface NewSupportRequest {
  category: SupportCategory;
  subject: string;
  message: string;
  ticketId?: string;
  paymentReference?: string;
  targetShowtimeId?: string;
}

export interface SupportQueueQuery {
  /** One status, or active (open, in progress and awaiting the member); all when absent */
  status?: SupportStatus | "active";
  category?: SupportCategory;
  /** me, unassigned, or a staff member's id */
  assignee?: string;
  /** A reference (KS-…), or the member's email or alias */
  q?: string;
  page?: number;
  pageSize?: number;
}

const mine = (id: string) => `/support/requests/${encodeURIComponent(id)}`;
const staff = (id: string) => `/admin/support/requests/${encodeURIComponent(id)}`;

/** GET /support/categories (public) */
export async function listSupportCategories() {
  return z.array(supportCategoryInfoSchema).parse(await http({ url: "/support/categories" }));
}

/** POST /support/requests: 5 an hour; the member is emailed the reference */
export async function createSupportRequest(request: NewSupportRequest) {
  return memberSupportRequestSchema.parse(
    await http({ url: "/support/requests", method: "POST", data: request }),
  );
}

/** GET /support/requests: latest activity first */
export async function listMySupportRequests(page: number, pageSize: number) {
  return memberSupportPageSchema.parse(
    await http({ url: "/support/requests", params: { page, pageSize } }),
  );
}

/** GET /support/requests/:id */
export async function getMySupportRequest(id: string) {
  return memberSupportRequestSchema.parse(await http({ url: mine(id) }));
}

/** POST /support/requests/:id/messages: reopens a recently resolved request */
export async function replyToSupportRequest({ id, body }: { id: string; body: string }) {
  return memberSupportRequestSchema.parse(
    await http({ url: `${mine(id)}/messages`, method: "POST", data: { body } }),
  );
}

/** GET /admin/support/requests: active requests oldest first, otherwise latest activity first */
export async function listSupportQueue(query: SupportQueueQuery) {
  return staffSupportPageSchema.parse(
    await http({ url: "/admin/support/requests", params: query }),
  );
}

/** GET /admin/support/requests/:id */
export async function getSupportRequest(id: string) {
  return staffSupportRequestSchema.parse(await http({ url: staff(id) }));
}

/** POST /admin/support/requests/:id/messages: a reply is emailed to the member, a note is not */
export async function writeSupportMessage({
  id,
  body,
  internal,
}: {
  id: string;
  body: string;
  internal: boolean;
}) {
  return staffSupportRequestSchema.parse(
    await http({ url: `${staff(id)}/messages`, method: "POST", data: { body, internal } }),
  );
}

/** PATCH /admin/support/requests/:id: resolving emails the member */
export async function updateSupportRequest({
  id,
  ...change
}: {
  id: string;
  status?: SupportStatus;
  assigneeId?: string | null;
}) {
  return staffSupportRequestSchema.parse(
    await http({ url: staff(id), method: "PATCH", data: change }),
  );
}

/* Hooks. The member's wait for `enabled` (signed in); staff's for a member of staff signed in. */

export function useSupportCategories() {
  return useQuery({
    queryKey: ["/support/categories"],
    queryFn: listSupportCategories,
    staleTime: 60 * 60_000,
  });
}

export function useMySupportRequests(
  { page, pageSize }: { page: number; pageSize: number },
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["/support/requests", { page, pageSize }],
    queryFn: () => listMySupportRequests(page, pageSize),
    enabled,
    placeholderData: (previous) => previous,
  });
}

export function useMySupportRequest(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [mine(id)],
    queryFn: () => getMySupportRequest(id),
    enabled,
    retry: false,
  });
}

export function useCreateSupportRequest() {
  return useMutation({ mutationKey: ["createSupportRequest"], mutationFn: createSupportRequest });
}

export function useReplyToSupportRequest() {
  return useMutation({ mutationKey: ["replyToSupportRequest"], mutationFn: replyToSupportRequest });
}

export function useSupportQueue(query: SupportQueueQuery, enabled: boolean) {
  return useQuery({
    queryKey: ["/admin/support/requests", query],
    queryFn: () => listSupportQueue(query),
    enabled,
    placeholderData: (previous) => previous,
  });
}

export function useSupportRequest(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [staff(id)],
    queryFn: () => getSupportRequest(id),
    enabled,
    retry: false,
  });
}

export function useWriteSupportMessage() {
  return useMutation({ mutationKey: ["writeSupportMessage"], mutationFn: writeSupportMessage });
}

export function useUpdateSupportRequest() {
  return useMutation({ mutationKey: ["updateSupportRequest"], mutationFn: updateSupportRequest });
}
