const TONE_CLASSES = {
  success:
    'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)] border-[var(--color-status-success-border)]',
  warning:
    'bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)] border-[var(--color-status-warning-border)]',
  danger:
    'bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)] border-[var(--color-status-danger-border)]',
  info:
    'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)] border-[var(--color-status-info-border)]',
  neutral:
    'bg-[var(--color-status-neutral-bg)] text-[var(--color-status-neutral-text)] border-[var(--color-status-neutral-border)]',
}

export default function StatusBadge({ label, tone = 'neutral' }) {
  const palette = TONE_CLASSES[tone] || TONE_CLASSES.neutral

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${palette}`}
    >
      {label}
    </span>
  )
}
