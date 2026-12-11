import type { Invitation, Member, Role, StaffRole } from "@fieldops/shared";
import { Copy, UserPlus } from "lucide-react";
import { Suspense, useState, type ReactNode } from "react";
import { Link, Outlet, useSearchParams } from "react-router";
import { roleLabel } from "@/app/navigation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDay } from "@/features/machines/format";
import { useMe } from "@/features/session/use-me";
import { ApiError } from "@/shared/api/api-error";
import { focusAfterClose } from "@/shared/ui/focus-after-close";
import { PageHeader } from "@/shared/ui/page";
import {
  invitationLink,
  useInvitations,
  useMembers,
  useRemoveMember,
  useRevokeInvitation,
  useUpdateMemberRole,
} from "./api";
import { useCopy } from "./use-copy";

/**
 * /members for owners and admins (docs/design/members.svg): everyone in the organization and
 * the pending invitations. "Invite" opens /members/invite as a panel over the page.
 */
export function MembersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const members = useMembers(page);

  const inviteButton = (
    <Button asChild>
      <Link to="/members/invite">
        <UserPlus aria-hidden="true" />
        Invite
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Members" actions={inviteButton} />

      <MemberList
        members={members}
        inviteButton={inviteButton}
        onPage={(next) => setSearchParams(next > 1 ? { page: String(next) } : {})}
      />
      <PendingInvitations />

      {/* The invite panel loads as its own chunk: keep the page on screen meanwhile. */}
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    </>
  );
}

function MemberList({
  members,
  inviteButton,
  onPage,
}: {
  members: ReturnType<typeof useMembers>;
  inviteButton: ReactNode;
  onPage: (page: number) => void;
}) {
  const { data: me } = useMe();
  if (members.isPending) {
    return (
      <div aria-busy="true" className="space-y-2">
        <span className="sr-only">Loading members…</span>
        {[1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (members.isError) {
    return (
      <Message title="Could not load members">
        <Button variant="outline" onClick={() => void members.refetch()}>
          Try again
        </Button>
      </Message>
    );
  }

  const { items, page, pageSize, total } = members.data;
  const viewer = me ? { userId: me.user.id, role: me.role } : null;
  const first = (page - 1) * pageSize + 1;
  const last = first + items.length - 1;

  return (
    <div aria-busy={members.isFetching} className={members.isPlaceholderData ? "opacity-60" : ""}>
      <MemberTable members={items} viewer={viewer} />
      <MemberCards members={items} viewer={viewer} />

      {total === 1 ? (
        <Message title="Invite your first colleague">
          <p className="text-sm text-muted-foreground">
            Create a link for a dispatcher, technician or customer and send it to them.
          </p>
          {inviteButton}
        </Message>
      ) : null}

      {total > pageSize ? (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Showing {first}–{last} of {total}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
              Previous
            </Button>
            <Button variant="outline" disabled={last >= total} onClick={() => onPage(page + 1)}>
              Next
            </Button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-4 flex flex-col items-center gap-3 rounded-lg border border-dashed p-8 text-center">
      <p className="font-medium">{title}</p>
      {children}
    </div>
  );
}

type Viewer = { userId: string; role: Role } | null;

const staffRoles: StaffRole[] = ["owner", "admin", "dispatcher", "technician"];

/**
 * What the signed-in owner or admin may do with a member (same rules as the API, FO-057):
 * only owners change or remove owners, a customer user keeps their role, and your own role
 * and membership are not changed from here.
 */
const permissionsFor = (viewer: Viewer, member: Member) => {
  const self = viewer?.userId === member.userId;
  const mayTouch = viewer !== null && (member.role !== "owner" || viewer.role === "owner");
  return {
    changeRole: mayTouch && !self && member.role !== "customer",
    remove: mayTouch && !self,
    roles: staffRoles.filter((role) => role !== "owner" || viewer?.role === "owner"),
  };
};

const failureMessage = (error: unknown, action: string) =>
  error instanceof ApiError && error.code === "LAST_OWNER"
    ? "An organization needs at least one owner. Make someone else an owner first."
    : `${action} Please try again.`;

/** The role as a select when the viewer may change it, else as text. */
function RoleControl({ member, viewer }: { member: Member; viewer: Viewer }) {
  const update = useUpdateMemberRole(member.id);
  const allowed = permissionsFor(viewer, member);
  const self = viewer?.userId === member.userId;
  if (!allowed.changeRole) {
    return (
      <span>
        {roleLabel[member.role]}
        {self ? " (you)" : ""}
      </span>
    );
  }
  return (
    <div className="space-y-1">
      <NativeSelect
        aria-label={`Role for ${member.name}`}
        value={update.isPending ? update.variables : member.role}
        disabled={update.isPending}
        onChange={(event) => update.mutate(event.target.value as StaffRole)}
      >
        {allowed.roles.map((role) => (
          <NativeSelectOption key={role} value={role}>
            {roleLabel[role]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {update.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {failureMessage(update.error, "The role could not be changed.")}
        </p>
      ) : null}
    </div>
  );
}

/** Remove, after asking. The person keeps their account and can be invited again. */
function RemoveMember({ member, viewer }: { member: Member; viewer: Viewer }) {
  const remove = useRemoveMember();
  if (!permissionsFor(viewer, member).remove) return null;
  return (
    <div className="space-y-1">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" size="sm" disabled={remove.isPending}>
            Remove <span className="sr-only">{member.name}</span>
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {member.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They are signed out and lose access to the organization. Their work orders and history
              stay. You can invite them again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                remove.mutate(member.id, {
                  // The row is gone: focus the page's Invite button instead of losing focus.
                  onSuccess: () => focusAfterClose('a[href="/members/invite"]'),
                })
              }
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {remove.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {failureMessage(remove.error, `${member.name} could not be removed.`)}
        </p>
      ) : null}
    </div>
  );
}

/** From 768 px. Below that the same rows are cards. */
function MemberTable({ members, viewer }: { members: Member[]; viewer: Viewer }) {
  return (
    <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
      <table className="w-full text-sm">
        <caption className="sr-only">Members</caption>
        <thead className="border-b bg-muted/60 text-left text-xs tracking-wide text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-4 py-2 font-medium">
              Name
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Role
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Customer
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <tr key={member.id} className="border-t">
              <td className="px-4 py-3">
                <p className="font-medium">{member.name}</p>
                <p className="text-muted-foreground">{member.email}</p>
              </td>
              <td className="px-4 py-3">
                <RoleControl member={member} viewer={viewer} />
              </td>
              <td className="px-4 py-3">{member.customer?.name ?? "–"}</td>
              <td className="px-4 py-3 text-right">
                <RemoveMember member={member} viewer={viewer} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MemberCards({ members, viewer }: { members: Member[]; viewer: Viewer }) {
  return (
    <ul className="space-y-2 md:hidden">
      {members.map((member) => (
        <li key={member.id} className="rounded-lg border bg-card p-5">
          <p className="font-medium">{member.name}</p>
          <p className="text-sm break-all text-muted-foreground">{member.email}</p>
          <div className="mt-2 flex flex-wrap items-start justify-between gap-2 text-sm">
            <div>
              <RoleControl member={member} viewer={viewer} />
              {member.customer ? <p className="mt-1">{member.customer.name}</p> : null}
            </div>
            <RemoveMember member={member} viewer={viewer} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** "Technician · expires Dec 14", or "expired" once the link no longer works. */
const invitationLine = (invitation: Invitation) => {
  const role = roleLabel[invitation.role];
  const customer = invitation.customer ? ` for ${invitation.customer.name}` : "";
  const expired = Date.parse(invitation.expiresAt) <= Date.now();
  return `${role}${customer} · ${expired ? "expired" : "expires"} ${formatDay(invitation.expiresAt)}`;
};

function PendingInvitations() {
  const invitations = useInvitations();

  const body = (() => {
    if (invitations.isPending) {
      return (
        <div aria-busy="true" className="space-y-2">
          <span className="sr-only">Loading invitations…</span>
          <Skeleton className="h-14 w-full" />
        </div>
      );
    }
    if (invitations.isError) {
      return (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm">The invitations could not be loaded.</p>
          <Button variant="outline" size="sm" onClick={() => void invitations.refetch()}>
            Try again
          </Button>
        </div>
      );
    }
    if (invitations.data.length === 0) {
      return <p className="text-sm text-muted-foreground">No pending invitations.</p>;
    }
    return (
      <ul className="divide-y rounded-lg border bg-card">
        {invitations.data.map((invitation) => (
          <InvitationRow key={invitation.id} invitation={invitation} />
        ))}
      </ul>
    );
  })();

  return (
    <section aria-labelledby="invitations-heading" className="mt-8">
      <h2 id="invitations-heading" className="mb-3 font-semibold">
        Pending invitations
      </h2>
      {body}
    </section>
  );
}

function InvitationRow({ invitation }: { invitation: Invitation }) {
  const copy = useCopy();
  const revoke = useRevokeInvitation();
  const [revokeFailed, setRevokeFailed] = useState(false);

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-3">
      <div className="min-w-0">
        <p className="font-medium break-all">{invitation.email}</p>
        <p className="text-sm text-muted-foreground">{invitationLine(invitation)}</p>
        {/* Announced: the button text alone changes silently. */}
        <p role="status" className="text-sm break-all">
          {copy.failed ? `Copy this link: ${invitationLink(invitation.id)}` : ""}
          <span className="sr-only">
            {copy.copied ? `Link for ${invitation.email} copied` : ""}
          </span>
        </p>
        {revokeFailed ? (
          <p role="alert" className="text-sm text-destructive">
            The invitation could not be revoked. Please try again.
          </p>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void copy.copy(invitationLink(invitation.id))}
        >
          <Copy aria-hidden="true" />
          {copy.copied ? "Copied" : "Copy link"}{" "}
          <span className="sr-only">for {invitation.email}</span>
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" size="sm" disabled={revoke.isPending}>
              Revoke <span className="sr-only">invitation for {invitation.email}</span>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Revoke the invitation for {invitation.email}?</AlertDialogTitle>
              <AlertDialogDescription>
                The link stops working. You can invite them again afterwards.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setRevokeFailed(false);
                  revoke.mutate(invitation.id, { onError: () => setRevokeFailed(true) });
                }}
              >
                Revoke
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </li>
  );
}
