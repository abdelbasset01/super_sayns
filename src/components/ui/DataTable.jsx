import EmptyState from './EmptyState'
import LoadingState from './LoadingState'

export default function DataTable({
  columns,
  rows,
  keyField = 'id',
  minWidthClass = 'min-w-[640px]',
  maxHeightClass = 'max-h-[480px]',
  loading = false,
  emptyTitle,
  emptyDescription,
  onResetFilters,
  onRowClick,
  rowClassName,
}) {
  if (loading) {
    return <LoadingState rows={5} />
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        title={emptyTitle || 'Aucun enregistrement'}
        description={
          emptyDescription ||
          'Aucune donnée disponible pour cette vue.'
        }
        actionLabel={onResetFilters ? 'Réinitialiser les filtres' : undefined}
        onAction={onResetFilters}
      />
    )
  }

  return (
    <div className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
      <div className={`overflow-x-auto overflow-y-auto ${maxHeightClass}`}>
        <table
          className={`w-full ${minWidthClass} border-collapse text-left text-sm`}
        >
          <thead>
            <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`sticky top-0 z-10 h-11 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-[13px] text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  } ${col.headerClassName || ''}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {rows.map((row) => {
              const extraClass =
                typeof rowClassName === 'function'
                  ? rowClassName(row)
                  : rowClassName || ''
              return (
                <tr
                  key={row[keyField]}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`transition-colors duration-150 ease-out ${
                    onRowClick
                      ? 'cursor-pointer hover:bg-[var(--color-row-hover)]'
                      : 'hover:bg-[var(--color-row-hover)]/70'
                  } ${extraClass}`}
                >
                  {columns.map((col) => {
                    const content = col.render
                      ? col.render(row)
                      : row[col.key]
                    const isPrimitive =
                      typeof content === 'string' ||
                      typeof content === 'number'
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-[11px] align-middle ${
                          col.align === 'right' ? 'text-right' : 'text-left'
                        } ${col.cellClassName || ''}`}
                      >
                        {isPrimitive ? (
                          <span
                            className="block max-w-[320px] truncate"
                            title={String(content)}
                          >
                            {content}
                          </span>
                        ) : (
                          content
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
