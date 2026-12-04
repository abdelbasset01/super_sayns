import { ChevronLeft, ChevronRight } from 'lucide-react'
import Button from './Button'

export default function Pagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  if (totalItems === 0) return null

  const start = (currentPage - 1) * pageSize + 1
  const end = Math.min(totalItems, currentPage * pageSize)

  return (
    <div className="flex flex-col items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-bg-surface)] px-4 py-2.5 text-xs text-[var(--color-text-secondary)] sm:flex-row">
      <p className="tabular-nums">
        Affichage <strong className="text-[var(--color-text-primary)]">{start}</strong>–
        <strong className="text-[var(--color-text-primary)]">{end}</strong> sur{' '}
        <strong className="text-[var(--color-text-primary)]">{totalItems}</strong>
      </p>

      <div className="flex items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Page précédente"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Précédent
        </Button>

        <span className="px-2 text-xs font-medium tabular-nums text-[var(--color-text-primary)]">
          {currentPage} / {totalPages}
        </span>

        <Button
          variant="secondary"
          size="sm"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Page suivante"
        >
          Suivant
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
