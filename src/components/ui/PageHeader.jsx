export default function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col gap-3 border-b border-[var(--color-border)] pb-3.5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 text-left">
        <h1 className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  )
}
