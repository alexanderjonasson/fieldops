import type { Machine, MachineListQuery } from "@fieldops/shared";
import { Plus, Search } from "lucide-react";
import { Suspense, type FormEvent, type ReactNode } from "react";
import { Link, Outlet, useSearchParams } from "react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useCustomerOptions } from "@/features/work-orders/api";
import { PageHeader } from "@/shared/ui/page";
import { useMachines } from "./api";
import { formatDay, formatHours } from "./format";
import { ServiceDueFlag } from "./service-due-flag";
import { hasFilters, parseListQuery, toSearchParams } from "./list-query";
import { useCanEditMachines } from "./use-can-edit-machines";

/**
 * /machines: search, customer filter and "Show archived" live in the URL. Rows open the machine
 * page; the create panel is a child route (/machines/new) over the list.
 */
export function MachineListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = parseListQuery(searchParams);
  const machines = useMachines(query);
  const customers = useCustomerOptions();
  const canEdit = useCanEditMachines();
  const search = searchParams.size > 0 ? `?${searchParams.toString()}` : "";

  const update = (patch: Partial<MachineListQuery>) =>
    setSearchParams(toSearchParams({ ...query, page: 1, ...patch }));

  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = new FormData(event.currentTarget).get("q");
    update({ q: typeof q === "string" && q.trim() ? q.trim() : undefined });
  };

  const newMachineButton = canEdit ? (
    <Button asChild>
      <Link to={`/machines/new${search}`}>
        <Plus aria-hidden="true" />
        New machine
      </Link>
    </Button>
  ) : null;

  return (
    <>
      <PageHeader title="Machines" actions={newMachineButton} />

      <div className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-3">
        {/* key resets the field when the URL changes elsewhere, e.g. "Clear filters" */}
        <form
          role="search"
          onSubmit={onSearch}
          className="flex min-w-60 flex-1 gap-2"
          key={query.q}
        >
          <Label htmlFor="machine-search" className="sr-only">
            Search machines
          </Label>
          <Input
            id="machine-search"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder="Search name, model, serial number…"
          />
          <Button type="submit" variant="outline">
            <Search aria-hidden="true" />
            Search
          </Button>
        </form>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="filter-customer">Customer</Label>
          <NativeSelect
            id="filter-customer"
            value={query.customerId ?? ""}
            onChange={(event) => update({ customerId: event.target.value || undefined })}
          >
            <NativeSelectOption value="">All customers</NativeSelectOption>
            {customers.data?.map((customer) => (
              <NativeSelectOption key={customer.id} value={customer.id}>
                {customer.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>

        <div className="flex h-9 items-center gap-2">
          <input
            id="show-archived"
            type="checkbox"
            className="size-4 accent-primary"
            checked={query.includeArchived}
            onChange={(event) => update({ includeArchived: event.target.checked })}
          />
          <Label htmlFor="show-archived">Show archived</Label>
        </div>
      </div>

      <ListBody
        machines={machines}
        query={query}
        newMachineButton={newMachineButton}
        onClearFilters={() => update({ q: undefined, customerId: undefined })}
        onPage={(page) => setSearchParams(toSearchParams({ ...query, page }))}
      />

      {/* The panel loads as its own chunk: keep the list on screen meanwhile. */}
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    </>
  );
}

function ListBody({
  machines,
  query,
  newMachineButton,
  onClearFilters,
  onPage,
}: {
  machines: ReturnType<typeof useMachines>;
  query: MachineListQuery;
  newMachineButton: ReactNode;
  onClearFilters: () => void;
  onPage: (page: number) => void;
}) {
  if (machines.isPending) {
    return (
      <div aria-busy="true" className="space-y-2">
        <span className="sr-only">Loading machines…</span>
        {[1, 2, 3, 4].map((row) => (
          <Skeleton key={row} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (machines.isError) {
    return (
      <Message title="Could not load machines">
        <Button variant="outline" onClick={() => void machines.refetch()}>
          Try again
        </Button>
      </Message>
    );
  }

  const { items, page, pageSize, total } = machines.data;

  if (total === 0) {
    return hasFilters(query) ? (
      <Message title="No machines match your filters">
        <Button variant="outline" onClick={onClearFilters}>
          Clear filters
        </Button>
      </Message>
    ) : (
      <Message title="No machines yet">{newMachineButton}</Message>
    );
  }

  const first = (page - 1) * pageSize + 1;
  const last = first + items.length - 1;

  return (
    <div aria-busy={machines.isFetching} className={machines.isPlaceholderData ? "opacity-60" : ""}>
      <MachineTable machines={items} />
      <MachineCards machines={items} />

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
    <div className="flex flex-col items-start gap-3 rounded-lg border bg-card p-6">
      <p className="font-medium">{title}</p>
      {children}
    </div>
  );
}

function MachineName({ machine, className }: { machine: Machine; className: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Link to={`/machines/${machine.id}`} className={className}>
        {machine.name}
      </Link>
      {machine.archivedAt ? <Badge variant="outline">Archived</Badge> : null}
    </span>
  );
}

const lastService = (machine: Machine) =>
  machine.lastServiceAt ? formatDay(machine.lastServiceAt) : "Never";

/** From 768 px. Below that the same rows are cards. */
function MachineTable({ machines }: { machines: Machine[] }) {
  return (
    <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
      <table className="w-full text-sm">
        <caption className="sr-only">Machines</caption>
        <thead className="border-b bg-muted/60 text-left text-xs tracking-wide text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-4 py-2 font-medium">
              Name
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Model
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Customer
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Last service
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Hours
            </th>
          </tr>
        </thead>
        <tbody>
          {machines.map((machine) => (
            // The name link stretches over the row: one click target, one tab stop.
            <tr key={machine.id} className="relative border-t transition-colors hover:bg-muted/40">
              <td className="px-4 py-3 font-medium">
                <MachineName
                  machine={machine}
                  className="outline-none after:absolute after:inset-0 focus-visible:underline"
                />
              </td>
              <td className="px-4 py-3">{machine.model ?? "–"}</td>
              <td className="px-4 py-3">{machine.customer.name}</td>
              <td className="px-4 py-3 whitespace-nowrap">{lastService(machine)}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                {machine.hourMeter === null ? "–" : formatHours(machine.hourMeter)}
                <ServiceDueFlag machine={machine} className="ml-2" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MachineCards({ machines }: { machines: Machine[] }) {
  return (
    <ul className="space-y-2 md:hidden">
      {machines.map((machine) => (
        <li
          key={machine.id}
          className="relative rounded-lg border bg-card p-4 transition-colors hover:border-foreground/25 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          <p className="font-medium">
            <MachineName machine={machine} className="outline-none after:absolute after:inset-0" />
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {[machine.customer.name, machine.model].filter(Boolean).join(" · ")}
          </p>
          <p className="text-sm text-muted-foreground">
            Last service: {lastService(machine)}
            {machine.hourMeter === null ? null : ` · ${formatHours(machine.hourMeter)}`}
          </p>
          <ServiceDueFlag machine={machine} />
        </li>
      ))}
    </ul>
  );
}
