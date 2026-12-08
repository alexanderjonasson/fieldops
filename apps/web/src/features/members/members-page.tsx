import type { Invitation, Member } from "@fieldops/shared";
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
import { Skeleton } from "@/components/ui/skeleton";
import { formatDay } from "@/features/machines/format";
import { PageHeader } from "@/shared/ui/page";
import { invitationLink, useInvitations, useMembers, useRevokeInvitation } from "./api";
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
  const first = (page - 1) * pageSize + 1;
  const last = first + items.length - 1;

  return (
    <div aria-busy={members.isFetching} className={members.isPlaceholderData ? "opacity-60" : ""}>
      <MemberTable members={items} />
      <MemberCards members={items} />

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

// shortcut: roles are read-only and there is no Remove yet, both come in FO-057
/** From 768 px. Below that the same rows are cards. */
function MemberTable({ members }: { members: Member[] }) {
  return (
    <div className="hidden overflow-x-auto rounded-lg border md:block">
      <table className="w-full text-sm">
        <caption className="sr-only">Members</caption>
        <thead className="bg-muted/50 text-left text-muted-foreground">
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
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <tr key={member.id} className="border-t">
              <td className="px-4 py-3">
                <p className="font-medium">{member.name}</p>
                <p className="text-muted-foreground">{member.email}</p>
              </td>
              <td className="px-4 py-3">{roleLabel[member.role]}</td>
              <td className="px-4 py-3">{member.customer?.name ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MemberCards({ members }: { members: Member[] }) {
  return (
    <ul className="space-y-2 md:hidden">
      {members.map((member) => (
        <li key={member.id} className="rounded-lg border p-4">
          <p className="font-medium">{member.name}</p>
          <p className="text-sm break-all text-muted-foreground">{member.email}</p>
          <p className="mt-1 text-sm">
            {roleLabel[member.role]}
            {member.customer ? ` · ${member.customer.name}` : ""}
          </p>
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
      <ul className="divide-y rounded-lg border">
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
