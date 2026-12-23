import { meResponseSchema, type DemoRole, type DemoSwitchInput } from "@fieldops/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { meQueryKey } from "@/features/session/use-me";
import { apiClient } from "@/shared/api/api-client";
import { ApiError } from "@/shared/api/api-error";

/** Signs in as another user of the current demo organization. */
export const switchDemoRole = (role: DemoRole) =>
  apiClient("/demo/switch", {
    method: "POST",
    body: { role } satisfies DemoSwitchInput,
    schema: meResponseSchema,
  });

/** Creates a demo organization (signed in as its dispatcher), then switches to the chosen role. */
export const startDemo = async (role: DemoRole) => {
  const me = await apiClient("/demo", { method: "POST", schema: meResponseSchema });
  return me.role === role ? me : switchDemoRole(role);
};

/** Starts a demo as the chosen role. The app replaces the current page once the session is cached. */
export const useStartDemo = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: startDemo,
    onSuccess: async (me) => {
      // /me may still be waiting for the server to wake: its 401 must not replace the demo.
      await queryClient.cancelQueries({ queryKey: meQueryKey });
      queryClient.setQueryData(meQueryKey, me);
    },
  });
};

export const demoFailureMessage = (error: unknown) =>
  error instanceof ApiError && error.status === 429
    ? "Too many demos started from this network. Please try again in a few minutes."
    : "The demo could not start. Please try again.";
