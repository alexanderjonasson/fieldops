import { z } from "zod";
import { idSchema, isoDateTimeSchema } from "./common";

/**
 * Photos of what broke, the finished job or the machine. The body of an upload is the image
 * itself (Content-Type image/jpeg, image/png or image/webp), not JSON.
 */
export const photoSchema = z.object({
  id: idSchema,
  /** Where the image itself is served, under /api/v1. */
  url: z.string(),
  uploadedBy: z.object({ id: idSchema, name: z.string() }).nullable(),
  createdAt: isoDateTimeSchema,
});
export type Photo = z.infer<typeof photoSchema>;

export const photosSchema = z.object({ items: z.array(photoSchema) });
export type Photos = z.infer<typeof photosSchema>;

/** The web app shrinks photos well below this before uploading. */
export const maxPhotoBytes = 2 * 1024 * 1024;
/** Per work order or machine. */
export const maxPhotos = 12;
