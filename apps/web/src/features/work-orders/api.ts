import type {
  AssignWorkOrderInput,
  CreateChecklistItemInput,
  CreateTimeEntryInput,
  UpdateChecklistItemInput,
  CreateWorkOrderInput,
  TransitionWorkOrderInput,
  WorkOrder,
  WorkOrderListQuery,
} from "@fieldops/shared";
import {
  checklistItemSchema,
  checklistSchema,
  paginatedCustomersSchema,
  paginatedMembersSchema,
  paginatedWorkOrdersSchema,
  timeEntriesSchema,
  timeEntrySchema,
  workOrderEventsSchema,
  workOrderSchema,
} from "@fieldops/shared";
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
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

const workOrderKey = (id: string) => [...workOrdersQueryKey, "detail", id] as const;

export const workOrderQueryOptions = (id: string) =>
  queryOptions({
    queryKey: workOrderKey(id),
    queryFn: ({ signal }) => apiClient(`/work-orders/${id}`, { schema: workOrderSchema, signal }),
  });

export const useWorkOrder = (id: string) => useQuery(workOrderQueryOptions(id));

export const useWorkOrderEvents = (id: string) =>
  useQuery({
    queryKey: [...workOrderKey(id), "events"],
    queryFn: ({ signal }) =>
      apiClient(`/work-orders/${id}/events`, { schema: workOrderEventsSchema, signal }),
    select: (data) => data.items,
  });

/**
 * Shows the saved order at once, then refetches lists and the timeline. After a 409
 * VERSION_CONFLICT nothing is refetched until the user chooses Reload (VersionConflictDialog).
 */
const useWorkOrderMutation = <TInput>(mutationFn: (input: TInput) => Promise<WorkOrder>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (order) => {
      queryClient.setQueryData(workOrderKey(order.id), order);
      return queryClient.invalidateQueries({ queryKey: workOrdersQueryKey });
    },
  });
};

export const useAssignWorkOrder = (id: string) =>
  useWorkOrderMutation((input: AssignWorkOrderInput) =>
    apiClient(`/work-orders/${id}/assign`, {
      method: "POST",
      body: input,
      schema: workOrderSchema,
    }),
  );

export const useTransitionWorkOrder = (id: string) =>
  useWorkOrderMutation((input: TransitionWorkOrderInput) =>
    apiClient(`/work-orders/${id}/transitions`, {
      method: "POST",
      body: input,
      schema: workOrderSchema,
    }),
  );

// shortcut: the first 100 technicians in a plain select, replaced by a searchable picker when teams grow
export const useTechnicians = () =>
  useQuery({
    queryKey: ["members", "technicians"],
    queryFn: ({ signal }) =>
      apiClient("/members?role=technician&pageSize=100", {
        schema: paginatedMembersSchema,
        signal,
      }),
    select: (data) => data.items,
  });

const checklistKey = (id: string) => [...workOrderKey(id), "checklist"] as const;

export const useChecklist = (workOrderId: string) =>
  useQuery({
    queryKey: checklistKey(workOrderId),
    queryFn: ({ signal }) =>
      apiClient(`/work-orders/${workOrderId}/checklist`, { schema: checklistSchema, signal }),
    select: (data) => data.items,
  });

/** Checklist changes refetch only the checklist: they do not touch the order or its version. */
const useChecklistMutation = <TInput>(
  workOrderId: string,
  mutationFn: (input: TInput) => Promise<unknown>,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: checklistKey(workOrderId) }),
  });
};

export const useAddChecklistItem = (workOrderId: string) =>
  useChecklistMutation(workOrderId, (input: CreateChecklistItemInput) =>
    apiClient(`/work-orders/${workOrderId}/checklist`, {
      method: "POST",
      body: input,
      schema: checklistItemSchema,
    }),
  );

export const useUpdateChecklistItem = (workOrderId: string) =>
  useChecklistMutation(
    workOrderId,
    ({ itemId, ...input }: UpdateChecklistItemInput & { itemId: string }) =>
      apiClient(`/work-orders/${workOrderId}/checklist/${itemId}`, {
        method: "PATCH",
        body: input,
        schema: checklistItemSchema,
      }),
  );

export const useDeleteChecklistItem = (workOrderId: string) =>
  useChecklistMutation(workOrderId, (itemId: string) =>
    apiClient(`/work-orders/${workOrderId}/checklist/${itemId}`, { method: "DELETE" }),
  );

const timeEntriesKey = (id: string) => [...workOrderKey(id), "time-entries"] as const;

export const useTimeEntries = (workOrderId: string) =>
  useQuery({
    queryKey: timeEntriesKey(workOrderId),
    queryFn: ({ signal }) =>
      apiClient(`/work-orders/${workOrderId}/time-entries`, { schema: timeEntriesSchema, signal }),
  });

const useTimeEntryMutation = <TInput>(
  workOrderId: string,
  mutationFn: (input: TInput) => Promise<unknown>,
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: timeEntriesKey(workOrderId) }),
  });
};

export const useLogTime = (workOrderId: string) =>
  useTimeEntryMutation(workOrderId, (input: CreateTimeEntryInput) =>
    apiClient(`/work-orders/${workOrderId}/time-entries`, {
      method: "POST",
      body: input,
      schema: timeEntrySchema,
    }),
  );

export const useDeleteTimeEntry = (workOrderId: string) =>
  useTimeEntryMutation(workOrderId, (entryId: string) =>
    apiClient(`/work-orders/${workOrderId}/time-entries/${entryId}`, { method: "DELETE" }),
  );
