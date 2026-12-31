interface StudioSkeletonProps {
  rows?: number;
  title?: string;
}

export function StudioSkeleton({ rows = 4, title = 'Génération en cours…' }: StudioSkeletonProps) {
  return (
    <div
      className="card-3d space-y-6 rounded-2xl p-6 lg:p-8"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="space-y-3 border-b border-[var(--border-subtle)] pb-5">
        <div className="h-3 w-28 animate-pulse rounded bg-[var(--surface-raised)]" />
        <div className="h-7 w-2/3 animate-pulse rounded bg-[var(--surface-raised)]" />
        <div className="h-4 w-5/6 animate-pulse rounded bg-[var(--surface-raised)]" />
      </div>

      <div className="space-y-4">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="space-y-2 border-b border-[var(--border-subtle)] pb-4 last:border-b-0 last:pb-0">
            <div className="flex items-center justify-between gap-4">
              <div className="h-4 w-1/3 animate-pulse rounded bg-[var(--surface-raised)]" />
              <div className="h-3 w-16 animate-pulse rounded bg-[var(--surface-raised)]" />
            </div>
            <div className="h-3.5 w-full animate-pulse rounded bg-[var(--surface-input)]" />
            <div className="h-3.5 w-4/5 animate-pulse rounded bg-[var(--surface-input)]" />
          </div>
        ))}
      </div>

      <p className="sr-only">{title}</p>
    </div>
  );
}
