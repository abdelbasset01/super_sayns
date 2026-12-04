export function FormField({ label, htmlFor, error, hint, required, children }) {
  return (
    <div className="space-y-1 text-left">
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-xs font-medium text-[var(--color-text-primary)]"
        >
          {label}
          {required && (
            <span
              className="ml-0.5 text-[var(--color-status-danger-text)]"
              aria-hidden="true"
            >
              *
            </span>
          )}
        </label>
      )}
      {children}
      {hint && !error && (
        <p className="text-[11px] text-[var(--color-text-muted)]">{hint}</p>
      )}
      {error && (
        <p className="text-[11px] font-medium text-[var(--color-status-danger-text)]">
          {error}
        </p>
      )}
    </div>
  )
}

const CONTROL_BASE =
  'w-full rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-3 py-2 text-[13px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none'

export function TextInput({ className = '', ...props }) {
  return <input className={`${CONTROL_BASE} ${className}`} {...props} />
}

export function SelectInput({ className = '', children, ...props }) {
  return (
    <select className={`${CONTROL_BASE} ${className}`} {...props}>
      {children}
    </select>
  )
}

export function TextareaInput({ className = '', ...props }) {
  return <textarea className={`${CONTROL_BASE} ${className}`} {...props} />
}
