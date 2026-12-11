import type { Customer, CustomerListQuery } from "@fieldops/shared";
import { Plus, Search } from "lucide-react";
import { Suspense, type FormEvent, type ReactNode } from "react";
import { Link, Outlet, useSearchParams } from "react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/shared/ui/page";
import { useCustomers } from "./api";
import { parseListQuery, toSearchParams } from "./list-query";
import { useCanEditCustomers } from "./use-can-edit-customers";

/**
 * /customers: search and "Show archived" live in the URL. The create and edit panel is a child
 * route (/customers/new, /customers/:id/edit) rendered over the list, so the list keeps its place.
 */
export function CustomerListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = parseListQuery(searchParams);
  const customers = useCustomers(query);
  const canEdit = useCanEditCustomers();
  // Panel links carry the list's search params, so closing the panel returns to the same list.
  const search = searchParams.size > 0 ? `?${searchParams.toString()}` : "";

  const update = (patch: Partial<CustomerListQuery>) =>
    setSearchParams(toSearchParams({ ...query, page: 1, ...patch }));

  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = new FormData(event.currentTarget).get("q");
    update({ q: typeof q === "string" && q.trim() ? q.trim() : undefined });
  };

  const newCustomerButton = canEdit ? (
    <Button asChild>
      <Link to={`/customers/new${search}`}>
        <Plus aria-hidden="true" />
        New customer
      </Link>
    </Button>
  ) : null;

  return (
    <>
      <PageHeader title="Customers" actions={newCustomerButton} />

      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        {/* key resets the field when the URL changes elsewhere, e.g. "Clear search" */}
        <form
          role="search"
          onSubmit={onSearch}
          className="flex min-w-60 flex-1 gap-2"
          key={query.q}
        >
          <Label htmlFor="customer-search" className="sr-only">
            Search customers
          </Label>
          <Input
            id="customer-search"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder="Search name, org number, email…"
          />
          <Button type="submit" variant="outline">
            <Search aria-hidden="true" />
            Search
          </Button>
        </form>

        <div className="flex items-center gap-2">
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
        customers={customers}
        query={query}
        canEdit={canEdit}
        search={search}
        newCustomerButton={newCustomerButton}
        onClearSearch={() => update({ q: undefined })}
        onPage={(page) => setSearchParams(toSearchParams({ ...query, page }))}
      />

      {/* The edit panel loads as its own chunk: keep the list on screen meanwhile. */}
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    </>
  );
}

function ListBody({
  customers,
  query,
  canEdit,
  search,
  newCustomerButton,
  onClearSearch,
  onPage,
}: {
  customers: ReturnType<typeof useCustomers>;
  query: CustomerListQuery;
  canEdit: boolean;
  search: string;
  newCustomerButton: ReactNode;
  onClearSearch: () => void;
  onPage: (page: number) => void;
}) {
  if (customers.isPending) {
    return (
      <div aria-busy="true" className="space-y-2">
        <span className="sr-only">Loading customers…</span>
        {[1, 2, 3, 4].map((row) => (
          <Skeleton key={row} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (customers.isError) {
    return (
      <Message title="Could not load customers">
        <Button variant="outline" onClick={() => void customers.refetch()}>
          Try again
        </Button>
      </Message>
    );
  }

  const { items, page, pageSize, total } = customers.data;

  if (total === 0) {
    return query.q ? (
      <Message title="No customers match your search">
        <Button variant="outline" onClick={onClearSearch}>
          Clear search
        </Button>
      </Message>
    ) : (
      <Message title="No customers yet">{newCustomerButton}</Message>
    );
  }

  const first = (page - 1) * pageSize + 1;
  const last = first + items.length - 1;
  const editPath = canEdit
    ? (customer: Customer) => `/customers/${customer.id}/edit${search}`
    : undefined;

  return (
    <div
      aria-busy={customers.isFetching}
      className={customers.isPlaceholderData ? "opacity-60" : ""}
    >
      <CustomerTable customers={items} editPath={editPath} />
      <CustomerCards customers={items} editPath={editPath} />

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
    <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed bg-card p-10 text-center">
      <p className="font-medium">{title}</p>
      {children}
    </div>
  );
}

const contact = (customer: Customer) =>
  [customer.contactEmail, customer.phone].filter(Boolean).join(" · ") || "–";

type EditPath = ((customer: Customer) => string) | undefined;

/** The name, as a link to the edit panel for staff and plain text for technicians. */
function CustomerName({
  customer,
  editPath,
  className,
}: {
  customer: Customer;
  editPath: EditPath;
  className: string;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {editPath ? (
        <Link to={editPath(customer)} className={className}>
          {customer.name}
        </Link>
      ) : (
        customer.name
      )}
      {customer.archivedAt ? <Badge variant="outline">Archived</Badge> : null}
    </span>
  );
}

// shortcut: no machine count column yet, replaced in FO-035
/** From 768 px. Below that the same rows are cards (docs/design/customers.svg). */
function CustomerTable({ customers, editPath }: { customers: Customer[]; editPath: EditPath }) {
  return (
    <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
      <table className="w-full text-sm">
        <caption className="sr-only">Customers</caption>
        <thead className="border-b bg-muted/60 text-left text-xs tracking-wide text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-4 py-2 font-medium">
              Name
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Org number
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Contact
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Address
            </th>
          </tr>
        </thead>
        <tbody>
          {customers.map((customer) => (
            // For staff the name link stretches over the row: one click target, one tab stop.
            <tr
              key={customer.id}
              className={
                editPath ? "relative border-t transition-colors hover:bg-muted/40" : "border-t"
              }
            >
              <td className="px-4 py-3 font-medium">
                <CustomerName
                  customer={customer}
                  editPath={editPath}
                  className="outline-none after:absolute after:inset-0 focus-visible:underline"
                />
              </td>
              <td className="px-4 py-3">{customer.orgNumber ?? "–"}</td>
              <td className="px-4 py-3">{contact(customer)}</td>
              <td className="px-4 py-3">{customer.address ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CustomerCards({ customers, editPath }: { customers: Customer[]; editPath: EditPath }) {
  return (
    <ul className="space-y-2 md:hidden">
      {customers.map((customer) => (
        <li
          key={customer.id}
          className={
            editPath
              ? "relative rounded-lg border p-4 transition-colors hover:bg-muted/40 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
              : "rounded-lg border p-4"
          }
        >
          <p className="font-medium">
            <CustomerName
              customer={customer}
              editPath={editPath}
              className="outline-none after:absolute after:inset-0"
            />
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{contact(customer)}</p>
        </li>
      ))}
    </ul>
  );
}
