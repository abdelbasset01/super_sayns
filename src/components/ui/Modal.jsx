import { useEffect } from 'react'
import { X } from 'lucide-react'

export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  size = 'md',
}) {
  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const sizeClass =
    size === 'xl'
      ? 'max-w-4xl'
      : size === 'lg'
        ? 'max-w-2xl'
        : size === 'sm'
          ? 'max-w-md'
          : 'max-w-xl'

  return (
    <div
      className="qaa-overlay-in fixed inset-0 z-50 flex items-end justify-center bg-[rgba(16,40,24,0.45)] p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div
        className={`qaa-dialog-in flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-overlay)] sm:rounded-md ${sizeClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-5 py-3">
          <div className="min-w-0 text-left">
            <h2
              id="modal-title"
              className="text-[16px] font-semibold leading-6 text-[var(--color-text-primary)]"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-sm leading-[22px] text-[var(--color-text-secondary)]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-[var(--color-text-muted)] transition-colors duration-150 ease-out hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  )
}
