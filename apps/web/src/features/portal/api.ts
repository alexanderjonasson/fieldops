import {
  paginatedPortalMachinesSchema,
  paginatedPortalOrdersSchema,
  portalOrderSchema,
} from "@fieldops/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/api-client";

export const portalQueryKey = ["portal"] as const;

/** Machine cards per page. Most customers have a handful, so paging is rare. */
export const portalMachinesPageSize = 24;
export const portalOrdersPageSize = 20;

export const usePortalMachines = (page: number) =>
  useQuery({
    queryKey: [...portalQueryKey, "machines", page],
    queryFn: ({ signal }) =>
      apiClient(`/portal/machines?page=${page}&pageSize=${portalMachinesPageSize}`, {
        schema: paginatedPortalMachinesSchema,
        signal,
      }),
    placeholderData: keepPreviousData,
  });

export const usePortalOrders = (page: number) =>
  useQuery({
    queryKey: [...portalQueryKey, "orders", page],
    queryFn: ({ signal }) =>
      apiClient(`/portal/orders?page=${page}&pageSize=${portalOrdersPageSize}`, {
        schema: paginatedPortalOrdersSchema,
        signal,
      }),
    placeholderData: keepPreviousData,
  });

export const usePortalOrder = (id: string) =>
  useQuery({
    queryKey: [...portalQueryKey, "order", id],
    queryFn: ({ signal }) =>
      apiClient(`/portal/orders/${encodeURIComponent(id)}`, { schema: portalOrderSchema, signal }),
  });
