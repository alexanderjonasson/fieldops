import type { WorkOrderSummary } from "@fieldops/shared";
import { workOrderListQuerySchema } from "@fieldops/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/shared/ui/page";
import { StatusBadge } from "@/shared/ui/status-badge";
import { isVersionConflict } from "@/shared/api/api-error";
import { useTransitionWorkOrder, useWorkOrders, workOrderQueryOptions } from "./api";
import { type MyOrdersTab, myOrdersFor } from "./my-orders";
import { formatDateTime } from "./format-date-time";
import { PriorityFlag } from "./priority-flag";
import { VersionConflictDialog } from "./version-conflict-dialog";

// shortcut: the technician's first 100 orders, sorted in the browser; add server-side sort when lists grow
const myOrdersQuery = workOrderListQuerySchema.parse({ assigneeId: "me", pageSize: 100 });

const tabs: { tab: MyOrdersTab; label: string }[] = [
  { tab: "active", label: "Active" },
  { tab: "completed", label: "Completed" },
];

/** /my-orders: the technician's own orders, built for a phone (docs/design/my-orders.svg). */
export function MyOrdersPage() {
  const [searchParams] = useSearchParams();
  const tab: MyOrdersTab = searchParams.get("tab") === "completed" ? "completed" : "active";
  const orders = useWorkOrders(myOrdersQuery);
  const all = orders.data?.items ?? [];
  const shown = myOrdersFor(all, tab);

  return (
    <>
      <PageHeader title="My orders" />

      <nav aria-label="Order status" className="mb-4 flex gap-1 rounded-lg bg-muted p-1">
        {tabs.map((item) => (
          <Link
            key={item.tab}
            to={item.tab === "active" ? "/my-orders" : "/my-orders?tab=completed"}
            aria-current={item.tab === tab ? "page" : undefined}
            className={cn(
              "flex min-h-11 flex-1 items-center justify-center rounded-md text-sm font-medium text-foreground/70",
              "aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm",
            )}
          >
            {item.label}
            {item.tab === "active" && orders.data ? ` (${myOrdersFor(all, "active").length})` : ""}
          </Link>
        ))}
      </nav>

      {orders.isPending ? (
        <div className="grid gap-3" aria-busy="true" aria-label="Loading orders">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : orders.isError ? (
        <div className="grid justify-items-center gap-3 rounded-lg border border-dashed p-8 text-center">
          <p className="font-medium">Could not load your orders.</p>
          <Button variant="outline" className="min-h-11" onClick={() => void orders.refetch()}>
            Try again
          </Button>
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          {tab === "active" ? "No active orders. Nice work." : "No completed orders yet."}
        </p>
      ) : (
        <ul className="grid gap-3" aria-label="Orders">
          {shown.map((order) => (
            <li key={order.id}>
              <OrderCard order={order} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function OrderCard({ order }: { order: WorkOrderSummary }) {
  return (
    // The title link stretches over the card, so a tap anywhere opens the order.
    <article className="relative grid gap-2 rounded-lg border bg-card p-4 transition-colors hover:border-foreground/25">
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-xs text-muted-foreground">{order.number}</p>
        <StatusBadge status={order.status} />
      </div>
      <h2 className="font-medium">
        <Link
          to={`/orders/${order.id}`}
          className="outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          {order.title}
        </Link>
        <PriorityFlag priority={order.priority} />
      </h2>
      <p className="text-sm text-muted-foreground">
        {order.machine ? `${order.customer.name} · ${order.machine.name}` : order.customer.name}
      </p>
      {/* Where to go and when, from docs/design/my-orders.svg (FO-075). */}
      {order.customer.address ? <p className="text-sm">{order.customer.address}</p> : null}
      {order.scheduledFor ? (
        <p className="text-sm text-muted-foreground">
          Scheduled <time dateTime={order.scheduledFor}>{formatDateTime(order.scheduledFor)}</time>
        </p>
      ) : null}
      {order.status === "ASSIGNED" ? <StartWorkButton order={order} /> : null}
    </article>
  );
}

/** The one-tap next step from the design: ASSIGNED → IN_PROGRESS without opening the order. */
function StartWorkButton({ order }: { order: WorkOrderSummary }) {
  const queryClient = useQueryClient();
  const start = useTransitionWorkOrder(order.id);
  const [loadFailed, setLoadFailed] = useState(false);

  // The list has no version, so read the current one right before the change (ADR-010).
  const onClick = async () => {
    setLoadFailed(false);
    try {
      const { version } = await queryClient.fetchQuery({
        ...workOrderQueryOptions(order.id),
        staleTime: 0,
      });
      start.mutate({ action: "start", version });
    } catch {
      setLoadFailed(true);
    }
  };

  return (
    // relative puts the button above the stretched card link.
    <div className="relative grid gap-2">
      <VersionConflictDialog error={start.error} onReload={start.reset} />
      {(start.isError && !isVersionConflict(start.error)) || loadFailed ? (
        <p role="alert" className="text-sm text-destructive">
          Could not start the work. Open the order and try again.
        </p>
      ) : null}
      <Button className="min-h-11 w-full" disabled={start.isPending} onClick={() => void onClick()}>
        {start.isPending ? "Starting…" : "Start work"}
      </Button>
    </div>
  );
}
