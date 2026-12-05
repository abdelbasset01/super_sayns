export default function LoadingState({ rows = 4 }) {
  return (
    <div
      className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)]"
      role="status"
      aria-busy="true"
      aria-label="Chargement des données"
    >
      <div className="flex h-11 items-center border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3">
        <div className="h-3 w-40 animate-pulse rounded bg-[var(--color-border)]" />
      </div>
      <div className="divide-y divide-[var(--color-border)]">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="flex h-11 items-center gap-4 px-3">
            <div className="h-3 w-20 animate-pulse rounded bg-[var(--color-border)]" />
            <div className="h-3 flex-1 animate-pulse rounded bg-[var(--color-bg-subtle)]" />
            <div className="h-3 w-24 animate-pulse rounded bg-[var(--color-border)]" />
          </div>
        ))}
      </div>
    </div>
  )
}
