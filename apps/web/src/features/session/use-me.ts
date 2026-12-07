import { meResponseSchema } from "@fieldops/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/api-client";

export const meQueryKey = ["me"] as const;

export const meQueryOptions = queryOptions({
  queryKey: meQueryKey,
  queryFn: ({ signal }) => apiClient("/me", { schema: meResponseSchema, signal }),
});

/** The signed-in user, their organization and role. A 401 means nobody is signed in. */
export const useMe = () => useQuery(meQueryOptions);
