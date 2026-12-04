export default function LoadingState({ rows = 4 }) {
  return (
    <div
      className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)]"
      role="status"
      aria-label="Chargement des données"
    >
      <div className="border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2.5">
        <div className="h-3 w-40 rounded bg-[var(--color-border)]" />
      </div>
      <div className="divide-y divide-[var(--color-border)]">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-4 px-3 py-3">
            <div className="h-3 w-20 rounded bg-[var(--color-border)]" />
            <div className="h-3 flex-1 rounded bg-[var(--color-bg-subtle)]" />
            <div className="h-3 w-24 rounded bg-[var(--color-border)]" />
          </div>
        ))}
      </div>
    </div>
  )
}
