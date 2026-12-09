import type { CreateServiceRequestInput } from "@fieldops/shared";
import {
  paginatedPortalMachinesSchema,
  paginatedPortalOrdersSchema,
  portalOrderSchema,
} from "@fieldops/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

// shortcut: the first 100 machines in a plain select, like the staff machine picker
/** The customer's active machines for the request form. */
export const usePortalMachineOptions = () =>
  useQuery({
    queryKey: [...portalQueryKey, "machines", "options"],
    queryFn: ({ signal }) =>
      apiClient("/portal/machines?pageSize=100", { schema: paginatedPortalMachinesSchema, signal }),
    select: (data) => data.items,
  });

/** POST /portal/orders (FO-047). Machines and orders refetch, so the new order shows first. */
export const useServiceRequest = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateServiceRequestInput) =>
      apiClient("/portal/orders", { method: "POST", body: input, schema: portalOrderSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: portalQueryKey }),
  });
};
