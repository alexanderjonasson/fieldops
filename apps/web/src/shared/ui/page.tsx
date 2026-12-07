import type { ReactNode } from "react";

/** Page title row: one h1 per page, optional actions on the right (wrap below on narrow screens). */
export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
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
