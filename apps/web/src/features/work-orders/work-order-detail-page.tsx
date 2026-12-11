import type { WorkOrder, WorkOrderAction, WorkOrderEvent } from "@fieldops/shared";
import { allowedActions } from "@fieldops/shared";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FormAlert } from "@/features/auth/form-alert";
import { PhotoSection } from "@/features/photos/photo-section";
import { useMe } from "@/features/session/use-me";
import { ApiError, isVersionConflict } from "@/shared/api/api-error";
import { BackLink } from "@/shared/ui/back-link";
import { StatusBadge } from "@/shared/ui/status-badge";
import { statusLabel } from "@/shared/ui/status-label";
import { useChecklist, useTransitionWorkOrder, useWorkOrder, useWorkOrderEvents } from "./api";
import { AssignDialog } from "./assign-dialog";
import { ChecklistSection } from "./checklist-section";
import { formatDateTime } from "./format-date-time";
import { TimeSection } from "./time-section";
import { VersionConflictDialog } from "./version-conflict-dialog";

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

/** Time can still be added to a completed order, until it is invoiced (FO-042). */
const lockedForTime = new Set<WorkOrder["status"]>(["INVOICED", "CANCELLED"]);
const closedStatuses = new Set<WorkOrder["status"]>(["COMPLETED", "INVOICED", "CANCELLED"]);

const isStaff = (role: string) => (staff as readonly string[]).includes(role);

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
        <BackToList />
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
function BackToList() {
  const { data: me } = useMe();
  const [to, label] =
    me?.role === "technician" ? ["/my-orders", "My orders"] : ["/orders", "Work orders"];
  return (
    <BackLink
      to={to}
      className="group inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft
        className="size-4 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none"
        aria-hidden="true"
      />
      {label}
    </BackLink>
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

  // After a status change the pressed button is gone: say the new status and move focus to the
  // next action (or the heading when there is none), so keyboard and screen reader users keep
  // their place (FO-073).
  const [changed, setChanged] = useState<{ status: WorkOrder["status"]; at: number } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  // Set when a status change succeeds, and used once the page shows the new status: the success
  // callback can run before React has rendered it, and the old buttons are about to go.
  const focusPending = useRef(false);
  useEffect(() => {
    if (!focusPending.current || transition.isPending || order.status !== changed?.status) return;
    focusPending.current = false;
    const next = actionsRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)");
    (next ?? headingRef.current)?.focus();
  }, [changed, order.status, transition.isPending]);

  const run = (action: StatusAction) =>
    transition.mutate(
      { action, version: order.version },
      {
        onSuccess: (updated) => {
          focusPending.current = true;
          setChanged({ status: updated.status, at: Date.now() });
        },
      },
    );

  // The API refuses COMPLETED with open items (FO-041); say so before the user tries.
  const checklist = useChecklist(order.id);
  const openItems = checklist.data?.filter((item) => !item.done).length ?? 0;
  const isAssignee = me !== undefined && order.assignee?.id === me.user.id;
  const office = me !== undefined && isStaff(me.role);

  return (
    <div className="grid gap-6">
      <BackToList />

      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="grid min-w-0 gap-2">
          <h1
            ref={headingRef}
            tabIndex={-1}
            // The number sits on its own line; the name keeps "WO-1001 · Title" for screen readers.
            aria-label={`${order.number} · ${order.title}`}
            className="text-2xl font-semibold tracking-tight outline-none"
          >
            <span className="block font-mono text-sm font-normal tracking-normal text-muted-foreground">
              {order.number}
            </span>
            {order.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <StatusBadge status={order.status} />
            {order.source === "CUSTOMER" ? (
              <Badge variant="secondary">Customer request</Badge>
            ) : null}
            <span>
              {order.source === "CUSTOMER" ? "Requested in the portal" : "Created"}{" "}
              {formatDateTime(order.createdAt)}
            </span>
            {order.priority === "HIGH" || order.priority === "URGENT" ? (
              <span className="font-medium text-destructive">
                {priorityLabel[order.priority]} priority
              </span>
            ) : null}
          </div>
          <p role="status" className="sr-only">
            {changed ? `Status changed to ${statusLabel[changed.status]}` : ""}
          </p>
        </div>

        {statusActions.length > 0 || actions.includes("cancel") ? (
          <div className="grid justify-items-start gap-2 sm:justify-items-end">
            <div ref={actionsRef} className="flex flex-wrap gap-2 sm:flex-row-reverse">
              {statusActions.map((action, index) => {
                const blocked = action === "complete" && openItems > 0;
                return (
                  <Button
                    key={action}
                    // A blocked main action goes quiet instead of showing a faded yellow button.
                    variant={index === 0 && !blocked ? "default" : "outline"}
                    disabled={transition.isPending || blocked}
                    aria-describedby={blocked ? "complete-blocked" : undefined}
                    onClick={() => run(action)}
                  >
                    {actionLabel[action]}
                  </Button>
                );
              })}
              {actions.includes("cancel") ? (
                <CancelButton disabled={transition.isPending} onConfirm={() => run("cancel")} />
              ) : null}
            </div>
            {statusActions.includes("complete") && openItems > 0 ? (
              <p id="complete-blocked" className="text-sm text-muted-foreground">
                Finish the checklist to mark the order completed ({openItems} left).
              </p>
            ) : null}
          </div>
        ) : null}
      </header>

      {transition.error ? <TransitionError error={transition.error} /> : null}
      <VersionConflictDialog error={transition.error} onReload={transition.reset} />

      <dl className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 xl:grid-cols-4">
        <Fact term="Customer">
          {office ? (
            <Link
              to={`/orders?customerId=${order.customer.id}`}
              className="rounded-sm font-medium underline underline-offset-4 outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ring"
            >
              {order.customer.name}
            </Link>
          ) : (
            <span className="font-medium">{order.customer.name}</span>
          )}
          {order.customer.address ? (
            <span className="block text-sm text-muted-foreground">{order.customer.address}</span>
          ) : null}
        </Fact>
        <Fact term="Machine">
          {order.machine ? (
            <Link
              to={`/machines/${order.machine.id}`}
              className="rounded-sm underline underline-offset-4 outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ring"
            >
              {order.machine.name}
            </Link>
          ) : (
            "None"
          )}
        </Fact>
        <Fact term="Scheduled">
          {order.scheduledFor ? formatDateTime(order.scheduledFor) : "Not scheduled"}
        </Fact>
        <Fact term="Assignee">
          <span className="flex flex-wrap items-center gap-2">
            {order.assignee?.name ?? "Unassigned"}
            {canAssign ? <AssignDialog order={order} /> : null}
          </span>
        </Fact>
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="divide-y rounded-lg border bg-card">
          <section aria-labelledby="description-heading" className="p-5">
            <h2 id="description-heading" className="mb-2 font-semibold">
              Description
            </h2>
            <p className="whitespace-pre-line">{order.description || "No description"}</p>
          </section>

          <PhotoSection
            path={`/work-orders/${order.id}/photos`}
            hint="Add photos of the fault and of the finished job."
            canAdd={office || isAssignee}
            userId={me?.user.id}
          />

          <ChecklistSection
            workOrderId={order.id}
            canPlan={office}
            canTick={office || isAssignee}
            closed={closedStatuses.has(order.status)}
          />

          <TimeSection
            workOrderId={order.id}
            userId={me?.user.id}
            canLog={(office || isAssignee) && !lockedForTime.has(order.status)}
          />
        </div>

        <Timeline orderId={order.id} />
      </div>
    </div>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-1 bg-card px-4 py-3">
      <dt className="text-xs font-medium text-muted-foreground">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function TransitionError({ error }: { error: Error }) {
  if (isVersionConflict(error)) return null;
  return <FormAlert>{error.message || "Could not change the status. Try again."}</FormAlert>;
}

function CancelButton({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => void }) {
  // After "Cancel order" the trigger is about to disappear: do not return focus to it, the page
  // moves focus once the order is cancelled (FO-073).
  const confirmed = useRef(false);
  return (
    <AlertDialog
      onOpenChange={(open) => {
        if (open) confirmed.current = false;
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="ghost" className="text-destructive" disabled={disabled}>
          Cancel order
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          if (confirmed.current) event.preventDefault();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this work order?</AlertDialogTitle>
          <AlertDialogDescription>
            A cancelled order cannot be reopened or assigned again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep order</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              confirmed.current = true;
              onConfirm();
            }}
          >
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
    <section aria-labelledby="timeline-heading" className="rounded-lg border bg-card p-5">
      <h2 id="timeline-heading" className="mb-4 font-semibold">
        Activity
      </h2>
      {events.isPending ? <Skeleton className="h-24 w-full" /> : null}
      {events.isError ? (
        <p className="text-sm text-muted-foreground">Could not load the activity.</p>
      ) : null}
      {events.data ? (
        <ol className="relative grid gap-4 before:absolute before:top-2 before:bottom-2 before:left-[3px] before:w-px before:bg-border">
          {events.data.map((event) => (
            <li key={event.id} className="relative grid gap-0.5 pl-5">
              <span
                aria-hidden="true"
                className="absolute top-1.5 left-0 size-[7px] rounded-full bg-muted-foreground/60"
              />
              <span className="text-sm">{describe(event)}</span>
              <span className="text-xs text-muted-foreground">
                {event.actor.name} ·{" "}
                <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
              </span>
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
