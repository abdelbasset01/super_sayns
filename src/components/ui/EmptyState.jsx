import { Inbox } from 'lucide-react'
import Button from './Button'

export default function EmptyState({
  title = 'Aucun résultat',
  description = 'Aucun élément ne correspond aux critères sélectionnés.',
  actionLabel,
  onAction,
}) {
  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-6 py-10 text-center">
      <span
        aria-hidden="true"
        className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]"
      >
        <Inbox className="h-5 w-5" />
      </span>
      <h3 className="mt-3 text-sm font-semibold text-[var(--color-text-primary)]">
        {title}
      </h3>
      <p className="mx-auto mt-1 max-w-md text-sm leading-[22px] text-[var(--color-text-secondary)]">
        {description}
      </p>
      {actionLabel && onAction && (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  )
}
