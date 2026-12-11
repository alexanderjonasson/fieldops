import type { MachineDetail, MachineHistoryItem } from "@fieldops/shared";
import { ChevronRight, Plus } from "lucide-react";
import { Suspense, useEffect, useRef, type ReactNode } from "react";
import { Link, Outlet, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMinutes } from "@/features/work-orders/format-minutes";
import { ApiError } from "@/shared/api/api-error";
import { StatusBadge } from "@/shared/ui/status-badge";
import { historyPageSize, useMachine, useMachineHistory } from "./api";
import { ArchivedBanner } from "./archived-banner";
import { cn } from "@/lib/utils";
import { formatDay, formatHours, formatPlainDate } from "./format";
import { ServiceDueFlag } from "./service-due-flag";
import { PhotoSection } from "@/features/photos/photo-section";
import { useMe } from "@/features/session/use-me";
import { useCanEditMachines } from "./use-can-edit-machines";
import { BackLink } from "@/shared/ui/back-link";

/** /machines/:id: details, counters and service history (docs/design/machine-detail.svg). */
export function MachineDetailPage() {
  const { id = "" } = useParams();
  const machine = useMachine(id);

  if (machine.isPending) {
    return (
      <div className="grid gap-4" aria-busy="true" aria-label="Loading machine">
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (machine.isError) {
    const notFound = machine.error instanceof ApiError && machine.error.status === 404;
    return (
      <div className="grid gap-4">
        <Breadcrumb />
        <h1 className="text-2xl font-semibold">
          {notFound ? "Machine not found" : "Could not load the machine"}
        </h1>
        {notFound ? (
          <p className="text-muted-foreground">
            It does not exist, or you do not have access to it.
          </p>
        ) : (
          <div>
            <Button variant="outline" onClick={() => void machine.refetch()}>
              Try again
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <MachineView machine={machine.data} />
      {/* The edit panel loads as its own chunk: keep the page on screen meanwhile. */}
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    </>
  );
}

function Breadcrumb({ machine }: { machine?: MachineDetail }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <li>
          <BackLink to="/machines" className="hover:text-foreground hover:underline">
            Machines
          </BackLink>
        </li>
        {machine ? (
          <>
            <li aria-hidden="true">
              <ChevronRight className="size-4" />
            </li>
            <li>
              <Link
                to={`/machines?customerId=${encodeURIComponent(machine.customer.id)}`}
                className="hover:text-foreground hover:underline"
              >
                {machine.customer.name}
              </Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight className="size-4" />
            </li>
            <li aria-current="page" className="text-foreground">
              {machine.name}
            </li>
          </>
        ) : null}
      </ol>
    </nav>
  );
}

function MachineView({ machine }: { machine: MachineDetail }) {
  const canEdit = useCanEditMachines();
  const { data: me } = useMe();
  const newOrderPath = `/orders/new?${new URLSearchParams({
    customerId: machine.customer.id,
    machineId: machine.id,
  }).toString()}`;

  // After Restore the banner and its button are gone: Edit takes their place, so focus it
  // rather than leave focus on the page body.
  const editRef = useRef<HTMLAnchorElement>(null);
  const wasArchived = useRef(Boolean(machine.archivedAt));
  useEffect(() => {
    if (wasArchived.current && !machine.archivedAt && document.activeElement === document.body) {
      editRef.current?.focus();
    }
    wasArchived.current = Boolean(machine.archivedAt);
  }, [machine.archivedAt]);

  return (
    <div className="grid gap-6">
      <Breadcrumb machine={machine} />

      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{machine.name}</h1>
        {canEdit && !machine.archivedAt ? (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link ref={editRef} to={`/machines/${machine.id}/edit`}>
                Edit
              </Link>
            </Button>
            <Button asChild>
              <Link to={newOrderPath}>
                <Plus aria-hidden="true" />
                New work order
              </Link>
            </Button>
          </div>
        ) : null}
      </header>

      {machine.archivedAt ? (
        <ArchivedBanner machine={machine} archivedAt={machine.archivedAt} canRestore={canEdit} />
      ) : null}

      <section aria-labelledby="details-heading">
        <h2 id="details-heading" className="sr-only">
          Details
        </h2>
        <dl className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-4">
          <Detail term="Customer">{machine.customer.name}</Detail>
          <Detail term="Model">{machine.model ?? "–"}</Detail>
          <Detail term="Serial number">{machine.serialNumber ?? "–"}</Detail>
          <Detail term="Location">{machine.location ?? "–"}</Detail>
          <Detail term="Installed">
            {machine.installedOn ? formatPlainDate(machine.installedOn) : "–"}
          </Detail>
          <Detail term="Last service">
            {machine.lastServiceAt ? formatDay(machine.lastServiceAt) : "Never"}
          </Detail>
          <Detail term="Hours">
            {machine.hourMeter === null ? "–" : formatHours(machine.hourMeter)}
            {machine.nextServiceHours === null ? null : (
              <span className="block text-sm text-muted-foreground">
                Next service at {formatHours(machine.nextServiceHours)}
              </span>
            )}
            <ServiceDueFlag machine={machine} />
          </Detail>
          <Detail term="Open orders">{String(machine.openOrderCount)}</Detail>
          <Detail term="Notes" className="sm:col-span-2 lg:col-span-4">
            <span className="whitespace-pre-line">{machine.notes ?? "–"}</span>
          </Detail>
        </dl>
      </section>

      <div className="rounded-lg border bg-card">
        <PhotoSection
          path={`/machines/${machine.id}/photos`}
          hint="Add photos of the machine, its rating plate and where it stands."
          canAdd={canEdit && !machine.archivedAt}
          userId={me?.user.id}
        />
      </div>

      <History machineId={machine.id} />
    </div>
  );
}

function Detail({
  term,
  className,
  children,
}: {
  term: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("grid content-start gap-1 bg-card px-4 py-3", className)}>
      <dt className="text-xs font-medium text-muted-foreground">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** What a history row says under the title, as in the wireframe. */
const historyLine = (item: MachineHistoryItem) => {
  const who = item.assignee?.name;
  const parts = item.completedAt
    ? [`Completed ${formatDay(item.completedAt)}${who ? ` by ${who}` : ""}`]
    : [`Created ${formatDay(item.createdAt)}`, who ? `assigned to ${who}` : "not assigned"];
  if (item.totalMinutes > 0) parts.push(formatMinutes(item.totalMinutes));
  if (item.checklist.total > 0)
    parts.push(`checklist ${item.checklist.done}/${item.checklist.total}`);
  return parts.join(" · ");
};

function History({ machineId }: { machineId: string }) {
  const history = useMachineHistory(machineId);

  const body = (() => {
    if (history.isPending) {
      return (
        <div aria-busy="true" className="space-y-2">
          <span className="sr-only">Loading service history…</span>
          {[1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-14 w-full" />
          ))}
        </div>
      );
    }
    if (history.isError) {
      return (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm">The service history could not be loaded.</p>
          <Button variant="outline" size="sm" onClick={() => void history.refetch()}>
            Try again
          </Button>
        </div>
      );
    }

    const items = history.data.pages.flatMap((page) => page.items);
    if (items.length === 0) {
      return <p className="text-sm text-muted-foreground">No work orders for this machine yet.</p>;
    }
    const total = history.data.pages[0]?.total ?? items.length;
    const older = Math.min(total - items.length, historyPageSize);

    return (
      <>
        <ul className="divide-y rounded-lg border bg-card">
          {items.map((item) => (
            <li
              key={item.id}
              className="relative p-3 transition-colors hover:bg-muted/40 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <Link
                  to={`/orders/${item.id}`}
                  className="font-medium outline-none after:absolute after:inset-0"
                >
                  {item.number} · {item.title}
                </Link>
                <StatusBadge status={item.status} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{historyLine(item)}</p>
            </li>
          ))}
        </ul>
        {history.hasNextPage ? (
          <Button
            variant="outline"
            className="mt-3"
            disabled={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            {history.isFetchingNextPage ? "Loading…" : `Show older (${older})`}
          </Button>
        ) : null}
      </>
    );
  })();

  return (
    <section aria-labelledby="history-heading">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="history-heading" className="font-semibold">
          Service history
        </h2>
        <span className="text-sm text-muted-foreground">Newest first</span>
      </div>
      {body}
    </section>
  );
}
