import type { PortalOrderSummary } from "@fieldops/shared";
import { Link } from "react-router";
import { formatDay } from "@/features/machines/format";
import { PageHeader } from "@/shared/ui/page";
import { usePortalOrders } from "./api";
import { PortalStatusBadge } from "./portal-status-badge";
import { LoadError, Loading, Message, Pagination } from "./portal-ui";
import { usePageParam } from "./use-page-param";

/** /portal/orders: the customer's orders, most recently updated first. */
export function PortalOrdersPage() {
  const [page, setPage] = usePageParam();
  const orders = usePortalOrders(page);

  return (
    <>
      <PageHeader title="My orders" />
      {orders.isPending ? (
        <Loading label="Loading orders…" className="h-20 w-full sm:col-span-2" />
      ) : orders.isError ? (
        <LoadError what="your orders" onRetry={() => void orders.refetch()} />
      ) : orders.data.total === 0 ? (
        <Message title="No orders yet" />
      ) : (
        <div aria-busy={orders.isFetching} className={orders.isPlaceholderData ? "opacity-60" : ""}>
          <OrderTable orders={orders.data.items} />
          <OrderCards orders={orders.data.items} />
          <Pagination
            page={orders.data.page}
            pageSize={orders.data.pageSize}
            shown={orders.data.items.length}
            total={orders.data.total}
            onPage={setPage}
          />
        </div>
      )}
    </>
  );
}

const orderLink = (order: PortalOrderSummary) => `/portal/orders/${order.id}`;

/** From 768 px. Below that the same orders are cards. */
function OrderTable({ orders }: { orders: PortalOrderSummary[] }) {
  return (
    <div className="hidden overflow-x-auto rounded-lg border md:block">
      <table className="w-full text-sm">
        <caption className="sr-only">Orders</caption>
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2 font-medium">
              Number
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              What
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Machine
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Status
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              Updated
            </th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            // The title link stretches over the row: one click target, one tab stop.
            <tr key={order.id} className="relative border-t hover:bg-muted/40">
              <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">{order.number}</td>
              <td className="px-4 py-3 font-medium">
                <Link
                  to={orderLink(order)}
                  className="outline-none after:absolute after:inset-0 focus-visible:underline"
                >
                  {order.title}
                </Link>
              </td>
              <td className="px-4 py-3">{order.machine?.name ?? "–"}</td>
              <td className="px-4 py-3">
                <PortalStatusBadge status={order.status} />
              </td>
              <td className="px-4 py-3 whitespace-nowrap">{formatDay(order.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OrderCards({ orders }: { orders: PortalOrderSummary[] }) {
  return (
    <ul className="grid gap-3 md:hidden" aria-label="Orders">
      {orders.map((order) => (
        <li key={order.id}>
          <article className="relative grid gap-2 rounded-lg border p-4 hover:bg-muted/40 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
            <div className="flex items-start justify-between gap-3">
              <p className="font-mono text-xs text-muted-foreground">{order.number}</p>
              <PortalStatusBadge status={order.status} />
            </div>
            <h2 className="font-medium">
              <Link to={orderLink(order)} className="outline-none after:absolute after:inset-0">
                {order.title}
              </Link>
            </h2>
            <p className="text-sm text-muted-foreground">
              {[order.machine?.name, `Updated ${formatDay(order.updatedAt)}`]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </article>
        </li>
      ))}
    </ul>
  );
}
