import type { WorkOrder, WorkOrderAction, WorkOrderEvent } from "@fieldops/shared";
import { allowedActions } from "@fieldops/shared";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import { staff } from "@/app/navigation";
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
import { FormAlert } from "@/features/auth/form-alert";
import { useMe } from "@/features/session/use-me";
import { ApiError } from "@/shared/api/api-error";
import { StatusBadge } from "@/shared/ui/status-badge";
import { statusLabel } from "@/shared/ui/status-label";
import { useTransitionWorkOrder, useWorkOrder, useWorkOrderEvents } from "./api";
import { AssignDialog } from "./assign-dialog";

type StatusAction = Exclude<WorkOrderAction, "assign">;

// Button text in the order the buttons appear. Cancel sits apart, behind a confirm dialog.
const actionLabel: Record<Exclude<StatusAction, "cancel">, string> = {
  start: "Start work",
  resume: "Resume work",
  complete: "Mark completed",
  waitForParts: "Waiting for parts",
  invoice: "Mark invoiced",
};

// Mirrors the API: the office can change the technician while the order is open.
const reassignable = new Set<WorkOrder["status"]>(["ASSIGNED", "IN_PROGRESS", "WAITING_FOR_PARTS"]);

const isStaff = (role: string) => (staff as readonly string[]).includes(role);

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const formatDate = (iso: string) => dateTime.format(new Date(iso));

const priorityLabel = { LOW: "Low", NORMAL: "Normal", HIGH: "High", URGENT: "Urgent" } as const;

/** /orders/:id: details, the status buttons the actor may use, and the timeline. */
export function WorkOrderDetailPage() {
  const { id = "" } = useParams();
  const order = useWorkOrder(id);

  if (order.isPending) {
    return (
      <div className="grid gap-4" aria-busy="true" aria-label="Loading work order">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (order.isError) {
    const notFound = order.error instanceof ApiError && order.error.status === 404;
    return (
      <div className="grid gap-4">
        <BackLink />
        <h1 className="text-2xl font-semibold">
          {notFound ? "Work order not found" : "Could not load the work order"}
        </h1>
        {notFound ? null : (
          <div>
            <Button variant="outline" onClick={() => void order.refetch()}>
              Try again
            </Button>
          </div>
        )}
      </div>
    );
  }

  return <WorkOrderDetail order={order.data} />;
}

/** Back to the list this role came from: technicians have no access to the full list. */
function BackLink() {
  const { data: me } = useMe();
  const [to, label] =
    me?.role === "technician" ? ["/my-orders", "My orders"] : ["/orders", "Work orders"];
  return (
    <Link
      to={to}
      className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {label}
    </Link>
  );
}

function WorkOrderDetail({ order }: { order: WorkOrder }) {
  const { data: me } = useMe();
  const transition = useTransitionWorkOrder(order.id);

  const actions = me
    ? allowedActions(order.status, { role: me.role, isAssignee: order.assignee?.id === me.user.id })
    : [];
  const canAssign =
    actions.includes("assign") ||
    (reassignable.has(order.status) && me !== undefined && isStaff(me.role));
  const statusActions = (Object.keys(actionLabel) as (keyof typeof actionLabel)[]).filter(
    (action) => actions.includes(action),
  );

  const run = (action: StatusAction) => transition.mutate({ action, version: order.version });

  return (
    <div className="grid gap-6">
      <BackLink />

      <header className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            {order.number} · {order.title}
          </h1>
          <StatusBadge status={order.status} />
        </div>
        <p className="text-sm text-muted-foreground">Created {formatDate(order.createdAt)}</p>

        {transition.error ? <TransitionError error={transition.error} /> : null}

        {statusActions.length > 0 || actions.includes("cancel") ? (
          <div className="flex flex-wrap gap-2">
            {statusActions.map((action, index) => (
              <Button
                key={action}
                variant={index === 0 ? "default" : "outline"}
                disabled={transition.isPending}
                onClick={() => run(action)}
              >
                {actionLabel[action]}
              </Button>
            ))}
            {actions.includes("cancel") ? (
              <CancelButton disabled={transition.isPending} onConfirm={() => run("cancel")} />
            ) : null}
          </div>
        ) : null}
      </header>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section aria-labelledby="details-heading" className="rounded-lg border p-4">
          <h2 id="details-heading" className="mb-3 font-semibold">
            Details
          </h2>
          <dl className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <Detail term="Customer">{order.customer.name}</Detail>
            <Detail term="Machine">{order.machine?.name ?? "None"}</Detail>
            <Detail term="Priority">{priorityLabel[order.priority]}</Detail>
            <Detail term="Scheduled">
              {order.scheduledFor ? formatDate(order.scheduledFor) : "Not scheduled"}
            </Detail>
            <Detail term="Assignee">
              <span className="flex flex-wrap items-center gap-3">
                {order.assignee?.name ?? "Unassigned"}
                {canAssign ? <AssignDialog order={order} /> : null}
              </span>
            </Detail>
            <Detail term="Description">
              <span className="whitespace-pre-line">{order.description || "No description"}</span>
            </Detail>
          </dl>
        </section>

        <Timeline orderId={order.id} />
      </div>
    </div>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd>{children}</dd>
    </>
  );
}

function TransitionError({ error }: { error: Error }) {
  // shortcut: a reload hint instead of the conflict dialog, replaced in FO-044
  if (error instanceof ApiError && error.code === "VERSION_CONFLICT") {
    return (
      <FormAlert>
        Someone else changed this order while you had it open. The latest version is shown now; try
        again if it is still needed.
      </FormAlert>
    );
  }
  return <FormAlert>{error.message || "Could not change the status. Try again."}</FormAlert>;
}

function CancelButton({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" className="text-destructive" disabled={disabled}>
          Cancel order
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this work order?</AlertDialogTitle>
          <AlertDialogDescription>
            A cancelled order cannot be reopened or assigned again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep order</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            Cancel order
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Timeline({ orderId }: { orderId: string }) {
  const events = useWorkOrderEvents(orderId);

  return (
    <section aria-labelledby="timeline-heading" className="rounded-lg border p-4">
      <h2 id="timeline-heading" className="mb-3 font-semibold">
        Timeline
      </h2>
      {events.isPending ? <Skeleton className="h-24 w-full" /> : null}
      {events.isError ? (
        <p className="text-sm text-muted-foreground">Could not load the timeline.</p>
      ) : null}
      {events.data ? (
        <ol className="grid gap-3">
          {events.data.map((event) => (
            <li key={event.id} className="grid gap-0.5 border-l-2 pl-3">
              <span className="text-sm text-muted-foreground">
                <time dateTime={event.createdAt}>{formatDate(event.createdAt)}</time> ·{" "}
                {event.actor.name}
              </span>
              <span>{describe(event)}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

const describe = (event: WorkOrderEvent): string => {
  switch (event.type) {
    case "CREATED":
      return "Created work order";
    case "ASSIGNED":
      return `Assigned to ${event.assignee?.name ?? "a removed user"}`;
    case "STATUS_CHANGED":
      return event.fromStatus && event.toStatus
        ? `${statusLabel[event.fromStatus]} → ${statusLabel[event.toStatus]}`
        : "Changed status";
  }
};
