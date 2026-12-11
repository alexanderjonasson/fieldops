import { maxPhotos, type Photo } from "@fieldops/shared";
import { Camera, Trash2 } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { FormAlert } from "@/features/auth/form-alert";
import { ApiError } from "@/shared/api/api-error";
import { useAddPhotos, useDeletePhoto, usePhotos } from "./api";

const when = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

type PhotoSectionProps = {
  /** GET lists the photos, POST adds one: /work-orders/:id/photos, /portal/orders/:id/photos … */
  path: string;
  title?: string;
  /** What the photos are for, under the heading. */
  hint: string;
  canAdd: boolean;
  /** The signed-in user, to offer removing their own photos. */
  userId?: string | undefined;
};

const uploadError = (error: Error) =>
  error instanceof ApiError
    ? (error.fieldErrors[0]?.message ?? error.message)
    : "The photo could not be uploaded. Try again.";

/** Photos of what broke, the finished job or the machine, with an upload button and a viewer. */
export function PhotoSection({ path, title = "Photos", hint, canAdd, userId }: PhotoSectionProps) {
  const headingId = useId();
  const photos = usePhotos(path);
  const add = useAddPhotos(path);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<Photo>();

  const items = photos.data?.items ?? [];
  const full = items.length >= maxPhotos;

  const onChoose = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, maxPhotos - items.length);
    // Cleared so choosing the same file again still fires change.
    event.target.value = "";
    if (files.length > 0) add.mutate(files);
  };

  return (
    <section aria-labelledby={headingId} className="p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id={headingId} className="font-semibold">
          {title}
          {items.length > 0 ? (
            <span className="ml-2 font-normal text-muted-foreground">{items.length}</span>
          ) : null}
        </h2>
        {canAdd ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={add.isPending || full}
              onClick={() => input.current?.click()}
            >
              <Camera aria-hidden="true" />
              {add.isPending ? "Uploading…" : "Add photos"}
            </Button>
            {/* image/* lets a phone offer the camera as well as the photo library. */}
            <input
              ref={input}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={onChoose}
              aria-label={`Add photos to ${title.toLowerCase()}`}
            />
          </>
        ) : null}
      </div>

      {add.isError ? <FormAlert>{uploadError(add.error)}</FormAlert> : null}
      {full && canAdd ? (
        <p className="mb-2 text-sm text-muted-foreground">
          {maxPhotos} photos is the most. Remove one to add another.
        </p>
      ) : null}

      {photos.isPending ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          <Skeleton className="aspect-square" />
          <Skeleton className="aspect-square" />
          <Skeleton className="aspect-square" />
        </div>
      ) : photos.isError ? (
        <p className="text-sm text-muted-foreground">The photos could not be loaded.</p>
      ) : items.length === 0 ? (
        <div className="text-sm text-muted-foreground">
          <p>No photos yet.</p>
          {canAdd ? <p>{hint}</p> : null}
        </div>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {items.map((photo, index) => (
            <li key={photo.id}>
              <button
                type="button"
                onClick={() => setOpen(photo)}
                className="block aspect-square w-full overflow-hidden rounded-md border bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                aria-label={`Photo ${index + 1} of ${items.length}${photo.uploadedBy ? `, by ${photo.uploadedBy.name}` : ""}`}
              >
                <img
                  src={photo.url}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform hover:scale-105"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      <PhotoViewer
        photo={open}
        path={path}
        canRemove={open !== undefined && userId !== undefined && open.uploadedBy?.id === userId}
        onClose={() => setOpen(undefined)}
      />
    </section>
  );
}

function PhotoViewer({
  photo,
  path,
  canRemove,
  onClose,
}: {
  photo: Photo | undefined;
  path: string;
  canRemove: boolean;
  onClose: () => void;
}) {
  const remove = useDeletePhoto(path);
  return (
    <Dialog open={photo !== undefined} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-3xl sm:max-w-3xl">
        <DialogTitle>Photo</DialogTitle>
        <DialogDescription>
          {photo
            ? `${photo.uploadedBy ? `Added by ${photo.uploadedBy.name}` : "Added"} on ${when.format(new Date(photo.createdAt))}`
            : null}
        </DialogDescription>
        {photo ? (
          <img
            src={photo.url}
            alt=""
            className="max-h-[70vh] w-full rounded-md bg-muted object-contain"
          />
        ) : null}
        {remove.isError ? <FormAlert>The photo could not be removed. Try again.</FormAlert> : null}
        {canRemove && photo ? (
          <div className="flex justify-end">
            <Button
              variant="outline"
              disabled={remove.isPending}
              onClick={() => remove.mutate(photo.url, { onSuccess: onClose })}
            >
              <Trash2 aria-hidden="true" />
              Remove photo
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
