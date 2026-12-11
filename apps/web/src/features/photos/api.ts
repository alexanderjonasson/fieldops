import { photoSchema, photosSchema } from "@fieldops/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/api-client";
import { shrinkImage } from "./shrink-image";

/** One cache entry per list path, for example /work-orders/:id/photos. */
const photosKey = (listPath: string) => ["photos", listPath] as const;

export const usePhotos = (listPath: string) =>
  useQuery({
    queryKey: photosKey(listPath),
    queryFn: ({ signal }) => apiClient(listPath, { schema: photosSchema, signal }),
  });

/** Shrinks each file in the browser, then uploads it to the path the list comes from. */
export const uploadPhotos = async (listPath: string, files: File[]) => {
  // One at a time: a phone on a weak connection should not start several uploads at once.
  for (const file of files) {
    const body = await shrinkImage(file);
    await apiClient(listPath, { method: "POST", body, schema: photoSchema });
  }
};

export const useAddPhotos = (listPath: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (files: File[]) => uploadPhotos(listPath, files),
    // Also after a failure part-way: the photos that made it should show.
    onSettled: () => queryClient.invalidateQueries({ queryKey: photosKey(listPath) }),
  });
};

export const useDeletePhoto = (listPath: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    // The photo's url is /api/v1/photos/:id; apiClient adds /api/v1 itself.
    mutationFn: (url: string) => apiClient(url.replace(/^\/api\/v1/, ""), { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: photosKey(listPath) }),
  });
};
