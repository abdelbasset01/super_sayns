export function FormField({ label, htmlFor, error, hint, required, children }) {
  return (
    <div className="space-y-1 text-left">
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-[13px] font-medium leading-[18px] text-[var(--color-text-primary)]"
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
        <p className="text-xs leading-[18px] text-[var(--color-text-muted)]">
          {hint}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="text-xs font-medium leading-[18px] text-[var(--color-status-danger-text)]"
        >
          {error}
        </p>
      )}
    </div>
  )
}

const CONTROL_BASE =
  'w-full rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] transition-[border-color,background-color] duration-150 ease-out placeholder:text-[var(--color-text-muted)] hover:border-[var(--color-border-strong)] focus:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:bg-[var(--color-bg-subtle)] disabled:opacity-70'

export function TextInput({ className = '', ...props }) {
  return (
    <input
      className={`${CONTROL_BASE} h-10 py-0 sm:h-9 ${className}`}
      {...props}
    />
  )
}

export function SelectInput({ className = '', children, ...props }) {
  return (
    <select
      className={`${CONTROL_BASE} h-10 py-0 sm:h-9 ${className}`}
      {...props}
    >
      {children}
    </select>
  )
}

export function TextareaInput({ className = '', ...props }) {
  return (
    <textarea
      className={`${CONTROL_BASE} min-h-24 py-2 ${className}`}
      {...props}
    />
  )
}
