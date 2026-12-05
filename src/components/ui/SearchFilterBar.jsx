import { RotateCcw, Search } from 'lucide-react'
import Button from './Button'

export default function SearchFilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Rechercher...',
  filters = [],
  onReset,
  hasActiveFilters = false,
}) {
  return (
    <div className="flex flex-col gap-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="relative min-w-0 flex-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] pr-3 pl-9 text-sm text-[var(--color-text-primary)] transition-[border-color,background-color] duration-150 ease-out placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-[var(--color-bg-surface)] sm:h-9"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {filters.map((filter) => (
          <label
            key={filter.id}
            className="flex min-w-[140px] flex-1 sm:flex-initial"
          >
            <span className="sr-only">{filter.label}</span>
            <select
              value={filter.value}
              onChange={(e) => filter.onChange(e.target.value)}
              aria-label={filter.label}
              className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2.5 text-sm text-[var(--color-text-primary)] transition-[border-color,background-color] duration-150 ease-out focus:border-[var(--color-primary)] sm:h-9"
            >
              {filter.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        ))}

        {hasActiveFilters && onReset && (
          <Button variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Réinitialiser
          </Button>
        )}
      </div>
    </div>
  )
}
