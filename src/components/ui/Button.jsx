const VARIANT_CLASSES = {
  primary:
    'border-transparent bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] active:bg-[var(--color-primary-dark)]',
  secondary:
    'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:border-[var(--color-primary-border)] hover:bg-[var(--color-bg-hover)] active:bg-[var(--color-bg-hover)]',
  ghost:
    'border-transparent bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] active:bg-[var(--color-bg-hover)]',
  danger:
    'border-[var(--color-status-danger-border)] bg-[var(--color-bg-surface)] text-[var(--color-status-danger-text)] hover:bg-[var(--color-status-danger-bg)] active:bg-[var(--color-status-danger-bg)]',
}

const SIZE_CLASSES = {
  // 40 px sur mobile (cible tactile), 36 px sur écran large.
  sm: 'h-10 px-2.5 text-xs sm:h-9',
  md: 'h-10 px-3.5 text-[13px] sm:h-9',
}

export default function Button({
  children,
  variant = 'secondary',
  size = 'md',
  type = 'button',
  className = '',
  disabled = false,
  ...props
}) {
  const variantStyle = VARIANT_CLASSES[variant] || VARIANT_CLASSES.secondary
  const sizeStyle = SIZE_CLASSES[size] || SIZE_CLASSES.md

  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border font-medium transition-[background-color,border-color,color,opacity] duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50 ${variantStyle} ${sizeStyle} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
