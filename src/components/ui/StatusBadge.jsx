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
  violet:
    'bg-[var(--color-status-violet-bg)] text-[var(--color-status-violet-text)] border-[var(--color-status-violet-border)]',
  slate:
    'bg-[var(--color-status-slate-bg)] text-[var(--color-status-slate-text)] border-[var(--color-status-slate-border)]',
  // Alias historiques utilisés par certaines pages.
  navy:
    'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)] border-[var(--color-status-info-border)]',
  accent:
    'bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)] border-[var(--color-status-danger-border)]',
  primary:
    'bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)] border-[var(--color-primary-border)]',
}

const DOT_CLASSES = {
  success: 'bg-[var(--color-status-success-text)]',
  warning: 'bg-[var(--color-status-warning-text)]',
  danger: 'bg-[var(--color-status-danger-text)]',
  info: 'bg-[var(--color-status-info-text)]',
  neutral: 'bg-[var(--color-status-neutral-text)]',
  violet: 'bg-[var(--color-status-violet-text)]',
  slate: 'bg-[var(--color-status-slate-text)]',
  navy: 'bg-[var(--color-status-info-text)]',
  accent: 'bg-[var(--color-status-danger-text)]',
  primary: 'bg-[var(--color-primary)]',
}

// Quel que soit l’appelant, deux libellés gardent toujours leur couleur
// conventionnelle (violet pour un arbitrage, gris-bleu pour une maintenance).
function resolveTone(label, tone) {
  const clean = String(label || '').trim().toLowerCase()
  if (clean === 'en maintenance') return 'slate'
  if (clean.startsWith('arbitrage')) return 'violet'
  return TONE_CLASSES[tone] ? tone : 'neutral'
}

export default function StatusBadge({ label, tone = 'neutral', dot = false }) {
  const resolvedTone = resolveTone(label, tone)
  const palette = TONE_CLASSES[resolvedTone] || TONE_CLASSES.neutral
  const dotColor = DOT_CLASSES[resolvedTone] || DOT_CLASSES.neutral

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-[18px] ${palette}`}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`}
        />
      )}
      {label}
    </span>
  )
}
