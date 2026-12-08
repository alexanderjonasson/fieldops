import type { WorkOrderListQuery, WorkOrderSummary } from "@fieldops/shared";
import { workOrderStatusSchema } from "@fieldops/shared";
import { Plus, Search } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/shared/ui/page";
import { StatusBadge } from "@/shared/ui/status-badge";
import { statusLabel } from "@/shared/ui/status-label";
import { useTechnicians, useWorkOrders } from "./api";
import { hasFilters, parseListQuery, toSearchParams } from "./list-query";

const sortLabel: Record<WorkOrderListQuery["sort"], string> = {
  "-createdAt": "Newest first",
  createdAt: "Oldest first",
  "-number": "Number, high to low",
  number: "Number, low to high",
};

const shortDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

/** Work order list for dispatchers and admins. Filters, sort and page live in the URL. */
export function WorkOrderListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = parseListQuery(searchParams);
  const orders = useWorkOrders(query);
  const technicians = useTechnicians();
  // A technician from a shared link may not be in the list (yet): keep the select on it anyway.
  const unknownAssignee =
    query.assigneeId !== undefined &&
    query.assigneeId !== "me" &&
    !technicians.data?.some((technician) => technician.userId === query.assigneeId);

  // Any filter change goes back to page 1, otherwise a narrower list can land on an empty page.
  const update = (patch: Partial<WorkOrderListQuery>) =>
    setSearchParams(toSearchParams({ ...query, page: 1, ...patch }));

  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = new FormData(event.currentTarget).get("q");
    update({ q: typeof q === "string" && q.trim() ? q.trim() : undefined });
  };

  const newOrderButton = (
    <Button asChild>
      <Link to="/orders/new">
        <Plus aria-hidden="true" />
        New work order
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Work orders" actions={newOrderButton} />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        {/* key resets the field when the URL changes elsewhere, e.g. "Clear filters" */}
        <form
          role="search"
          onSubmit={onSearch}
          className="flex min-w-60 flex-1 gap-2"
          key={query.q}
        >
          <Label htmlFor="order-search" className="sr-only">
            Search work orders
          </Label>
          <Input
            id="order-search"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder="Search number, title, customer…"
          />
          <Button type="submit" variant="outline">
            <Search aria-hidden="true" />
            Search
          </Button>
        </form>

        <Filter label="Status">
          <NativeSelect
            id="filter-status"
            value={query.status ?? ""}
            onChange={(event) =>
              update({ status: workOrderStatusSchema.safeParse(event.target.value).data })
            }
          >
            <NativeSelectOption value="">All</NativeSelectOption>
            {workOrderStatusSchema.options.map((status) => (
              <NativeSelectOption key={status} value={status}>
                {statusLabel[status]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Filter>

        <Filter label="Assignee">
          <NativeSelect
            id="filter-assignee"
            value={query.assigneeId ?? ""}
            onChange={(event) => update({ assigneeId: event.target.value || undefined })}
          >
            <NativeSelectOption value="">Anyone</NativeSelectOption>
            <NativeSelectOption value="me">Assigned to me</NativeSelectOption>
            {technicians.data?.map((technician) => (
              <NativeSelectOption key={technician.userId} value={technician.userId}>
                {technician.name}
              </NativeSelectOption>
            ))}
            {unknownAssignee ? (
              <NativeSelectOption value={query.assigneeId}>
                {technicians.isPending ? "Loading technicians…" : "Another technician"}
              </NativeSelectOption>
            ) : null}
          </NativeSelect>
        </Filter>

        <Filter label="Sort">
          <NativeSelect
            id="filter-sort"
            value={query.sort}
            onChange={(event) => update({ sort: event.target.value as WorkOrderListQuery["sort"] })}
          >
            {Object.entries(sortLabel).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Filter>
      </div>

      <ListBody
        orders={orders}
        query={query}
        newOrderButton={newOrderButton}
        onClearFilters={() => setSearchParams({})}
        onPage={(page) => setSearchParams(toSearchParams({ ...query, page }))}
      />
    </>
  );
}

function Filter({ label, children }: { label: string; children: ReactNode }) {
  const id = `filter-${label.toLowerCase()}`;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function ListBody({
  orders,
  query,
  newOrderButton,
  onClearFilters,
  onPage,
}: {
  orders: ReturnType<typeof useWorkOrders>;
  query: WorkOrderListQuery;
  newOrderButton: ReactNode;
  onClearFilters: () => void;
  onPage: (page: number) => void;
}) {
  if (orders.isPending) {
    return (
      <div aria-busy="true" className="space-y-2">
        <span className="sr-only">Loading work orders…</span>
        {[1, 2, 3, 4].map((row) => (
          <Skeleton key={row} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (orders.isError) {
    return (
      <Message title="Could not load work orders">
        <Button variant="outline" onClick={() => void orders.refetch()}>
          Try again
        </Button>
      </Message>
    );
  }

  const { items, page, pageSize, total } = orders.data;

  if (total === 0) {
    return hasFilters(query) ? (
      <Message title="No work orders match your filters">
        <Button variant="outline" onClick={onClearFilters}>
          Clear filters
        </Button>
      </Message>
    ) : (
      <Message title="No work orders yet">{newOrderButton}</Message>
    );
  }

  const first = (page - 1) * pageSize + 1;
  const last = first + items.length - 1;

  return (
    <div aria-busy={orders.isFetching} className={orders.isPlaceholderData ? "opacity-60" : ""}>
      <OrderTable orders={items} />
      <OrderCards orders={items} />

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
    </div>
  );
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed p-10 text-center">
      <p className="font-medium">{title}</p>
      {children}
    </div>
  );
}

const customerAndMachine = (order: WorkOrderSummary) =>
  order.machine ? `${order.customer.name} · ${order.machine.name}` : order.customer.name;

/** From 768 px. Below that the same rows are cards (docs/design/order-list.svg). */
function OrderTable({ orders }: { orders: WorkOrderSummary[] }) {
  return (
    <div className="hidden overflow-x-auto rounded-lg border md:block">
      <table className="w-full text-sm">
        <caption className="sr-only">Work orders</caption>
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2 font-medium">
              Number
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Title
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Customer · machine
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Status
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Assignee
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Created
            </th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            // The title link stretches over the whole row, so the row is one click target and one tab stop.
            <tr key={order.id} className="relative border-t hover:bg-muted/40">
              <td className="px-4 py-3 font-mono text-xs">{order.number}</td>
              <td className="px-4 py-3 font-medium">
                <Link
                  to={`/orders/${order.id}`}
                  className="outline-none after:absolute after:inset-0 focus-visible:underline focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                >
                  {order.title}
                </Link>
              </td>
              <td className="px-4 py-3">{customerAndMachine(order)}</td>
              <td className="px-4 py-3">
                <StatusBadge status={order.status} />
              </td>
              <td className="px-4 py-3">{order.assignee?.name ?? "Unassigned"}</td>
              <td className="px-4 py-3 whitespace-nowrap">
                <time dateTime={order.createdAt}>
                  {shortDate.format(new Date(order.createdAt))}
                </time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OrderCards({ orders }: { orders: WorkOrderSummary[] }) {
  return (
    <ul className="space-y-2 md:hidden">
      {orders.map((order) => (
        <li key={order.id}>
          <Link
            to={`/orders/${order.id}`}
            className="block rounded-lg border p-4 outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs text-muted-foreground">{order.number}</p>
                <p className="truncate font-medium">{order.title}</p>
              </div>
              <StatusBadge status={order.status} />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {customerAndMachine(order)} · {order.assignee?.name ?? "Unassigned"}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
