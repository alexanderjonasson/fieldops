import type { PortalMachine } from "@fieldops/shared";
import { formatDay } from "@/features/machines/format";
import { PageHeader } from "@/shared/ui/page";
import { usePortalMachines } from "./api";
import { LoadError, Loading, Message, Pagination } from "./portal-ui";
import { usePageParam } from "./use-page-param";

/** /portal: the customer's start page, one card per machine (docs/design/portal.svg). */
export function PortalMachinesPage() {
  const [page, setPage] = usePageParam();
  const machines = usePortalMachines(page);

  return (
    <>
      <PageHeader title="My machines" />
      {machines.isPending ? (
        <Loading label="Loading machines…" className="h-28 w-full" />
      ) : machines.isError ? (
        <LoadError what="your machines" onRetry={() => void machines.refetch()} />
      ) : machines.data.total === 0 ? (
        <Message title="No machines registered yet">
          <p className="text-sm text-muted-foreground">
            Contact your service company to add your machines.
          </p>
        </Message>
      ) : (
        <div
          aria-busy={machines.isFetching}
          className={machines.isPlaceholderData ? "opacity-60" : ""}
        >
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Machines">
            {machines.data.items.map((machine) => (
              <li key={machine.id}>
                <MachineCard machine={machine} />
              </li>
            ))}
          </ul>
          <Pagination
            page={machines.data.page}
            pageSize={machines.data.pageSize}
            shown={machines.data.items.length}
            total={machines.data.total}
            onPage={setPage}
          />
        </div>
      )}
    </>
  );
}

const openOrders = (count: number) =>
  count === 0 ? "No open orders" : count === 1 ? "1 open order" : `${count} open orders`;

function MachineCard({ machine }: { machine: PortalMachine }) {
  return (
    <article className="grid h-full gap-1 rounded-lg border p-4">
      <h2 className="font-medium">{machine.name}</h2>
      {machine.model ? <p className="text-sm text-muted-foreground">{machine.model}</p> : null}
      <dl className="mt-2 grid gap-1 text-sm">
        <div className="flex gap-1">
          <dt className="text-muted-foreground">Last service:</dt>
          <dd>{machine.lastServiceAt ? formatDay(machine.lastServiceAt) : "Not yet"}</dd>
        </div>
        <div>
          <dt className="sr-only">Open orders</dt>
          <dd className={machine.openOrderCount > 0 ? "font-medium" : "text-muted-foreground"}>
            {openOrders(machine.openOrderCount)}
          </dd>
        </div>
      </dl>
    </article>
  );
}
