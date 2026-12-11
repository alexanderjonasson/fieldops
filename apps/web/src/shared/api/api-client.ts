import { problemDetailsSchema } from "@fieldops/shared";
import type { z } from "zod";
import { ApiError } from "./api-error";

type RequestOptions<T extends z.ZodType> = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  /** JSON, or a Blob such as a photo. */
  body?: unknown;
  /** Response schema from the contract. Parsing catches API drift early. */
  schema?: T;
  signal?: AbortSignal;
};

const toApiError = async (response: Response): Promise<ApiError> => {
  if (response.headers.get("content-type")?.includes("application/problem+json")) {
    const problem = problemDetailsSchema.safeParse(await response.json());
    if (problem.success) return new ApiError(problem.data);
  }
  // Not one of ours, e.g. a proxy error page or the server is still waking up.
  return new ApiError({
    type: "about:blank",
    title: response.statusText || "Request failed",
    status: response.status,
    code: response.status >= 500 ? "INTERNAL" : "VALIDATION_FAILED",
  });
};

/** Calls /api/v1 with the session cookie and returns the parsed body, or throws ApiError. */
export async function apiClient<T extends z.ZodType = z.ZodUnknown>(
  path: string,
  { method = "GET", body, schema, signal }: RequestOptions<T> = {},
): Promise<z.infer<T>> {
  // A Blob (a photo) is sent as it is, with its own type. Everything else is JSON.
  const raw = body instanceof Blob;
  const response = await fetch(`/api/v1${path}`, {
    method,
    credentials: "same-origin",
    headers:
      body === undefined ? undefined : { "Content-Type": raw ? body.type : "application/json" },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    signal,
  });

  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as z.infer<T>;

  const data: unknown = await response.json();
  return (schema ? schema.parse(data) : data) as z.infer<T>;
}
