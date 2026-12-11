import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDay } from "@/features/machines/format";
import { PhotoSection } from "@/features/photos/photo-section";
import { useMe } from "@/features/session/use-me";
import { ApiError } from "@/shared/api/api-error";
import { usePortalOrder } from "./api";
import { PortalStatusBadge } from "./portal-status-badge";
import { BackLink } from "@/shared/ui/back-link";

function BackToOrders() {
  return (
    <BackLink
      to="/portal/orders"
      className="group inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft
        aria-hidden="true"
        className="size-4 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none"
      />
      My orders
    </BackLink>
  );
}

/**
 * /portal/orders/:id: what the customer may see of one order. No technician, notes, checklist
 * or time (FO-045).
 */
export function PortalOrderPage() {
  const { id = "" } = useParams();
  const order = usePortalOrder(id);
  const { data: me } = useMe();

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
        <BackToOrders />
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
        <BackToOrders />
        <p className="font-mono text-sm text-muted-foreground">{number}</p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <PortalStatusBadge status={status} />
        </div>
      </div>

      <dl className="flex flex-wrap divide-x rounded-lg border bg-card">
        <Field label="Machine">{machine?.name ?? "No machine"}</Field>
        <Field label="Received">{formatDay(createdAt)}</Field>
        <Field label="Last update">{formatDay(updatedAt)}</Field>
        {completedAt ? <Field label="Completed">{formatDay(completedAt)}</Field> : null}
      </dl>

      <div className="divide-y rounded-lg border bg-card">
        <section aria-labelledby="description-heading" className="grid gap-2 p-5">
          <h2 id="description-heading" className="font-semibold">
            Description
          </h2>
          {description ? (
            <p className="whitespace-pre-line">{description}</p>
          ) : (
            <p className="text-muted-foreground">No description.</p>
          )}
        </section>

        <PhotoSection
          path={`/portal/orders/${order.data.id}/photos`}
          hint="Add photos of the fault, so the technician brings the right parts."
          canAdd
          userId={me?.user.id}
        />
      </div>
    </article>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-36 flex-1 gap-1 px-4 py-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
