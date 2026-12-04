import Button from './Button'

export default function EmptyState({
  title = 'Aucun résultat',
  description = 'Aucun élément ne correspond aux critères sélectionnés.',
  actionLabel,
  onAction,
}) {
  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-4 py-8 text-left">
      <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
        {title}
      </h3>
      <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
        {description}
      </p>
      {actionLabel && onAction && (
        <div className="mt-3">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  )
}
