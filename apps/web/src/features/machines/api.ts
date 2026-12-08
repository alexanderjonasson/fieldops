import type {
  CreateMachineInput,
  MachineDetail,
  MachineListQuery,
  UpdateMachineInput,
} from "@fieldops/shared";
import {
  machineDetailSchema,
  machineSchema,
  paginatedMachineHistorySchema,
  paginatedMachinesSchema,
} from "@fieldops/shared";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { apiClient } from "@/shared/api/api-client";
import { toSearchParams } from "./list-query";

export const machinesQueryKey = ["machines"] as const;

export const useMachines = (query: MachineListQuery) =>
  useQuery({
    queryKey: [...machinesQueryKey, "list", query],
    queryFn: ({ signal }) =>
      apiClient(`/machines?${toSearchParams(query).toString()}`, {
        schema: paginatedMachinesSchema,
        signal,
      }),
    placeholderData: keepPreviousData,
  });

export const useMachine = (id: string) =>
  useQuery({
    queryKey: [...machinesQueryKey, "detail", id],
    queryFn: ({ signal }) =>
      apiClient(`/machines/${encodeURIComponent(id)}`, { schema: machineDetailSchema, signal }),
  });

/** How many older orders "Show older" loads at a time. */
export const historyPageSize = 5;

/** Newest first. "Show older" fetches the next page and appends it (docs/design/machine-detail.svg). */
export const useMachineHistory = (id: string) =>
  useInfiniteQuery({
    queryKey: [...machinesQueryKey, "history", id],
    queryFn: ({ pageParam, signal }) =>
      apiClient(
        `/machines/${encodeURIComponent(id)}/history?page=${pageParam}&pageSize=${historyPageSize}`,
        { schema: paginatedMachineHistorySchema, signal },
      ),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });

// shortcut: the first 100 machines of the customer in a plain select, like the customer picker
/** Active machines of one customer, for the work order form. Off until a customer is chosen. */
export const useMachineOptions = (customerId: string) =>
  useQuery({
    queryKey: [...machinesQueryKey, "options", customerId],
    queryFn: ({ signal }) =>
      apiClient(`/machines?customerId=${encodeURIComponent(customerId)}&pageSize=100`, {
        schema: paginatedMachinesSchema,
        signal,
      }),
    select: (data) => data.items,
    enabled: customerId !== "",
  });

export const useCreateMachine = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateMachineInput) =>
      apiClient("/machines", { method: "POST", body: input, schema: machineSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: machinesQueryKey }),
  });
};

export const useUpdateMachine = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateMachineInput) =>
      apiClient(`/machines/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: input,
        schema: machineSchema,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: machinesQueryKey }),
  });
};

/**
 * Archive (true) or restore (false). The machine page shows the new state at once, so focus
 * can move to the button that replaces the one just pressed; the rest refetches.
 */
export const useSetMachineArchived = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (archived: boolean) =>
      apiClient(`/machines/${encodeURIComponent(id)}/${archived ? "archive" : "restore"}`, {
        method: "POST",
        schema: machineSchema,
      }),
    onSuccess: (machine) => {
      queryClient.setQueryData<MachineDetail>([...machinesQueryKey, "detail", id], (detail) =>
        detail ? { ...detail, ...machine } : detail,
      );
      return queryClient.invalidateQueries({ queryKey: machinesQueryKey });
    },
  });
};
