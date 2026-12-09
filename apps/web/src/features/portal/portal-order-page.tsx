import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDay } from "@/features/machines/format";
import { ApiError } from "@/shared/api/api-error";
import { usePortalOrder } from "./api";
import { PortalStatusBadge } from "./portal-status-badge";

function BackLink() {
  return (
    <Link
      to="/portal/orders"
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ChevronLeft aria-hidden="true" className="size-4" />
      My orders
    </Link>
  );
}

/**
 * /portal/orders/:id: what the customer may see of one order. No technician, notes, checklist
 * or time (FO-045).
 */
export function PortalOrderPage() {
  const { id = "" } = useParams();
  const order = usePortalOrder(id);

  if (order.isPending) {
    return (
      <div aria-busy="true" className="grid gap-4">
        <span className="sr-only">Loading order…</span>
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-32 w-full max-w-2xl" />
      </div>
    );
  }

  if (order.isError) {
    const notFound = order.error instanceof ApiError && order.error.status === 404;
    return (
      <div className="grid gap-4">
        <BackLink />
        <h1 className="text-2xl font-semibold">
          {notFound ? "Order not found" : "Could not load the order"}
        </h1>
        {notFound ? (
          <p className="text-muted-foreground">
            It does not exist, or it belongs to another customer.
          </p>
        ) : (
          <div>
            <Button variant="outline" onClick={() => void order.refetch()}>
              Try again
            </Button>
          </div>
        )}
      </div>
    );
  }

  const { number, title, status, machine, description, createdAt, updatedAt, completedAt } =
    order.data;

  return (
    <article className="grid max-w-2xl gap-6">
      <div className="grid gap-2">
        <BackLink />
        <p className="font-mono text-sm text-muted-foreground">{number}</p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <PortalStatusBadge status={status} />
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
        <Field label="Machine">{machine?.name ?? "No machine"}</Field>
        <Field label="Received">{formatDay(createdAt)}</Field>
        <Field label="Last update">{formatDay(updatedAt)}</Field>
        {completedAt ? <Field label="Completed">{formatDay(completedAt)}</Field> : null}
      </dl>

      <section aria-labelledby="description-heading" className="grid gap-2">
        <h2 id="description-heading" className="font-medium">
          Description
        </h2>
        {description ? (
          <p className="whitespace-pre-line">{description}</p>
        ) : (
          <p className="text-muted-foreground">No description.</p>
        )}
      </section>
    </article>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
