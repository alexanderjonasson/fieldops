import type { CreateWorkOrderInput, WorkOrderListQuery } from "@fieldops/shared";
import {
  paginatedCustomersSchema,
  paginatedWorkOrdersSchema,
  workOrderSchema,
} from "@fieldops/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/api-client";
import { toSearchParams } from "./list-query";

export const workOrdersQueryKey = ["work-orders"] as const;

export const useWorkOrders = (query: WorkOrderListQuery) =>
  useQuery({
    queryKey: [...workOrdersQueryKey, query],
    queryFn: ({ signal }) =>
      apiClient(`/work-orders?${toSearchParams(query).toString()}`, {
        schema: paginatedWorkOrdersSchema,
        signal,
      }),
    // Keep the old rows on screen while a new filter loads, instead of flashing skeletons.
    placeholderData: keepPreviousData,
  });

export const useCreateWorkOrder = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWorkOrderInput) =>
      apiClient("/work-orders", { method: "POST", body: input, schema: workOrderSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workOrdersQueryKey }),
  });
};

// shortcut: loads the first 100 customers into a plain select, replaced by a searchable picker when lists grow
export const useCustomerOptions = () =>
  useQuery({
    queryKey: ["customers", "options"],
    queryFn: ({ signal }) =>
      apiClient("/customers?pageSize=100", { schema: paginatedCustomersSchema, signal }),
    select: (data) => data.items,
  });
