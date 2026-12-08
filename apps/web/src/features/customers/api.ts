import type { CreateCustomerInput, CustomerListQuery, UpdateCustomerInput } from "@fieldops/shared";
import { customerSchema, paginatedCustomersSchema } from "@fieldops/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/api-client";
import { toSearchParams } from "./list-query";

/** Also the prefix of the work order form's customer options, so a new customer shows up there. */
export const customersQueryKey = ["customers"] as const;

export const useCustomers = (query: CustomerListQuery) =>
  useQuery({
    queryKey: [...customersQueryKey, "list", query],
    queryFn: ({ signal }) =>
      apiClient(`/customers?${toSearchParams(query).toString()}`, {
        schema: paginatedCustomersSchema,
        signal,
      }),
    placeholderData: keepPreviousData,
  });

export const useCustomer = (id: string) =>
  useQuery({
    queryKey: [...customersQueryKey, "detail", id],
    queryFn: ({ signal }) =>
      apiClient(`/customers/${encodeURIComponent(id)}`, { schema: customerSchema, signal }),
  });

export const useCreateCustomer = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCustomerInput) =>
      apiClient("/customers", { method: "POST", body: input, schema: customerSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersQueryKey }),
  });
};

export const useUpdateCustomer = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateCustomerInput) =>
      apiClient(`/customers/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: input,
        schema: customerSchema,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersQueryKey }),
  });
};

/** Archive (true) or restore (false). Also refreshes the work order form's customer options. */
export const useSetCustomerArchived = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (archived: boolean) =>
      apiClient(`/customers/${encodeURIComponent(id)}/${archived ? "archive" : "restore"}`, {
        method: "POST",
        schema: customerSchema,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersQueryKey }),
  });
};
