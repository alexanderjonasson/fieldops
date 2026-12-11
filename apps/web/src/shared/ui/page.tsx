import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/** Page title row: one h1 per page, optional actions on the right (wrap below on narrow screens). */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  /** One line under the title: what the page is for, or a count. */
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

/** Stand-in for a screen that a later task builds. */
export function PlaceholderPage({ title, task }: { title: string; task: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
        This page is built in {task}.
      </div>
    </>
  );
}

/** Centered message for whole-page states: signed out, failed to load, not found. */
export function FullPageMessage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main
      id="main"
      className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </main>
  );
}

/** Shown while a page's code is still downloading (routes are code-split, FO-061). */
export function PageLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-full max-w-xl" />
    </div>
  );
}
