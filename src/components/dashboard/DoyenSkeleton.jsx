function Skeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-[var(--color-border)] ${className}`}
    />
  )
}

function SkeletonCard({ className = '' }) {
  return (
    <div
      className={`rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 ${className}`}
    >
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-3 h-8 w-20" />
      <Skeleton className="mt-2 h-4 w-40" />
    </div>
  )
}

export default function DoyenSkeleton() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-label="Chargement du tableau de bord de la faculté"
    >
      <div className="flex flex-col gap-4 border-b border-[var(--color-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-80 max-w-full" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-8 w-32" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <SkeletonCard key={index} />
        ))}
      </div>

      <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-6">
        <Skeleton className="h-5 w-72 max-w-full" />
        <Skeleton className="mt-2 h-4 w-96 max-w-full" />
        <div className="mt-5 space-y-4">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-8 w-full" />
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-6 lg:col-span-6">
          <Skeleton className="h-5 w-56 max-w-full" />
          <Skeleton className="mx-auto mt-6 h-36 w-36 rounded-full" />
        </div>
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-6 lg:col-span-6">
          <Skeleton className="h-5 w-56 max-w-full" />
          <Skeleton className="mt-6 h-40 w-full" />
        </div>
      </div>

      <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-6">
        <Skeleton className="h-5 w-72 max-w-full" />
        <Skeleton className="mt-4 h-20 w-full" />
      </div>
    </div>
  )
}
