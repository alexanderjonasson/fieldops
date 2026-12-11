import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function Message({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed bg-card p-10 text-center">
      <p className="font-medium">{title}</p>
      {children}
    </div>
  );
}

export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <Message title={`Could not load ${what}`}>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </Message>
  );
}

export function Loading({ label, className }: { label: string; className: string }) {
  return (
    <div aria-busy="true" className="grid gap-3 sm:grid-cols-2">
      <span className="sr-only">{label}</span>
      {[1, 2, 3, 4].map((item) => (
        <Skeleton key={item} className={className} />
      ))}
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  shown,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  shown: number;
  total: number;
  onPage: (page: number) => void;
}) {
  if (total <= pageSize && page === 1) return null;
  const first = (page - 1) * pageSize + 1;
  const last = first + shown - 1;
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        Showing {first}–{last} of {total}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="outline" disabled={last >= total} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  );
}
