import type {
  CreateInvitationInput,
  InvitationSignUpInput,
  MeResponse,
  StaffRole,
} from "@fieldops/shared";
import {
  invitationPreviewSchema,
  invitationSchema,
  memberSchema,
  meResponseSchema,
  paginatedInvitationsSchema,
  paginatedMembersSchema,
} from "@fieldops/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { meQueryKey } from "@/features/session/use-me";
import { apiClient } from "@/shared/api/api-client";

/** Also the prefix of the assign dialog's technician list, so a new member shows up there. */
export const membersQueryKey = ["members"] as const;
const invitationsQueryKey = ["invitations"] as const;

export const useMembers = (page: number) =>
  useQuery({
    queryKey: [...membersQueryKey, "list", page],
    queryFn: ({ signal }) =>
      apiClient(`/members?page=${page}`, { schema: paginatedMembersSchema, signal }),
    placeholderData: keepPreviousData,
  });

// shortcut: the first 100 pending invitations, no paging; an organization rarely has more
export const useInvitations = () =>
  useQuery({
    queryKey: invitationsQueryKey,
    queryFn: ({ signal }) =>
      apiClient("/invitations?pageSize=100", { schema: paginatedInvitationsSchema, signal }),
    select: (data) => data.items,
  });

/** After a role change or removal: the list, the assign dialog, and /me if it was our own row. */
const useRefreshMembers = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: membersQueryKey }),
      queryClient.invalidateQueries({ queryKey: meQueryKey }),
    ]);
};

export const useUpdateMemberRole = (id: string) => {
  const refresh = useRefreshMembers();
  return useMutation({
    mutationFn: (role: StaffRole) =>
      apiClient(`/members/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: { role },
        schema: memberSchema,
      }),
    onSettled: refresh,
  });
};

export const useRemoveMember = () => {
  const refresh = useRefreshMembers();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient(`/members/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSettled: refresh,
  });
};

export const useCreateInvitation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInvitationInput) =>
      apiClient("/invitations", { method: "POST", body: input, schema: invitationSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: invitationsQueryKey }),
  });
};

export const useRevokeInvitation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient(`/invitations/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: invitationsQueryKey }),
  });
};

/** The link to send: the accept page in this web app. */
export const invitationLink = (id: string) =>
  `${window.location.origin}/invite/${encodeURIComponent(id)}`;

// The accept page (/invite/:id).

export const useInvitationPreview = (id: string) =>
  useQuery({
    queryKey: ["invites", id],
    queryFn: ({ signal }) =>
      apiClient(`/invites/${encodeURIComponent(id)}`, { schema: invitationPreviewSchema, signal }),
  });

/**
 * Accept (signed in) or sign up through the invitation. Both answer the new session's
 * MeResponse: it goes straight into the cache, and everything else is refetched for the new
 * organization.
 */
const useJoin = <T>(
  request: (input: T) => Promise<MeResponse>,
  onJoined: (me: MeResponse) => void,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    // Here, not in mutate(): the new session re-renders the page, and the form that called
    // mutate() may be gone by then.
    onSuccess: (me) => {
      queryClient.removeQueries({
        predicate: ({ queryKey: [key] }) => key !== meQueryKey[0] && key !== "invites",
      });
      queryClient.setQueryData(meQueryKey, me);
      onJoined(me);
    },
  });
};

export const useAcceptInvitation = (id: string, onJoined: (me: MeResponse) => void) =>
  useJoin(
    () =>
      apiClient(`/invites/${encodeURIComponent(id)}/accept`, {
        method: "POST",
        schema: meResponseSchema,
      }),
    onJoined,
  );

export const useInvitationSignUp = (id: string, onJoined: (me: MeResponse) => void) =>
  useJoin(
    (input: InvitationSignUpInput) =>
      apiClient(`/invites/${encodeURIComponent(id)}/sign-up`, {
        method: "POST",
        body: input,
        schema: meResponseSchema,
      }),
    onJoined,
  );
