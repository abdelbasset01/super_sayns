export const PRIORITY_LEVELS = [
  {
    rank: 1,
    usage: 'cours',
    label: 'Cours',
    optionLabel: '1 – Cours (priorité la plus haute)',
    teacherOptionLabel: '1 – Cours (séance de rattrapage)',
    groupHeader: 'Priorité 1 – Cours',
    description:
      'Enseignement régulier ou séance de rattrapage (priorité la plus haute).',
    badgeClass:
      'bg-[var(--color-primary)] text-white border-[var(--color-primary)]',
    calendarClass:
      'bg-[var(--color-primary)] text-white',
    swatchClass: 'bg-[var(--color-primary)]',
  },
  {
    rank: 2,
    usage: 'examen',
    label: 'Examen',
    optionLabel: '2 – Examen',
    teacherOptionLabel: '2 – Examen',
    groupHeader: 'Priorité 2 – Examen',
    description:
      'Épreuve officielle, contrôle continu ou soutenance programmée.',
    badgeClass:
      'bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary)] font-semibold',
    calendarClass:
      'bg-[var(--color-primary-soft)] text-[var(--color-primary)]',
    swatchClass: 'bg-[var(--color-primary-border)]',
  },
  {
    rank: 3,
    usage: 'evenement',
    label: 'Événement',
    optionLabel: '3 – Événement',
    teacherOptionLabel: '3 – Événement',
    groupHeader: 'Priorité 3 – Événement',
    description:
      'Colloque, séminaire, journée scientifique ou conférence.',
    badgeClass:
      'bg-[var(--color-bg-surface)] text-[var(--color-primary)] border-[var(--color-primary-border)]',
    calendarClass:
      'bg-[var(--color-bg-surface)] text-[var(--color-primary)]',
    swatchClass: 'bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)]',
  },
  {
    rank: 4,
    usage: 'reunion',
    label: 'Réunion',
    optionLabel: '4 – Réunion',
    teacherOptionLabel: '4 – Réunion',
    groupHeader: 'Priorité 4 – Réunion',
    description:
      'Réunion pédagogique, conseil de département ou commission.',
    badgeClass:
      'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] border-[var(--color-border-strong)]',
    calendarClass:
      'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]',
    swatchClass: 'bg-[var(--color-bg-subtle)] border border-[var(--color-border-strong)]',
  },
  {
    rank: 5,
    usage: 'libre',
    label: 'Usage libre',
    optionLabel: '5 – Usage libre (priorité la plus basse)',
    teacherOptionLabel: '5 – Usage libre (priorité la plus basse)',
    groupHeader: 'Priorité 5 – Usage libre',
    description:
      'Révision ou travail autonome sans priorité sur les activités planifiées.',
    badgeClass:
      'bg-[var(--color-status-neutral-bg)] text-[var(--color-status-neutral-text)] border-[var(--color-status-neutral-border)]',
    calendarClass:
      'bg-[var(--color-status-neutral-bg)] text-[var(--color-status-neutral-text)]',
    swatchClass: 'bg-[var(--color-status-neutral-bg)] border border-[var(--color-status-neutral-border)]',
  },
]

const PRIORITY_BY_USAGE = new Map(
  PRIORITY_LEVELS.map((level) => [level.usage, level]),
)

export function getPriorityByUsage(usage) {
  return PRIORITY_BY_USAGE.get(usage) || PRIORITY_LEVELS[4]
}

export function getPriorityRank(usage) {
  return getPriorityByUsage(usage).rank
}

export function getAllowedPrioritiesForRole(role) {
  if (role === 'etudiant') {
    return PRIORITY_LEVELS.filter((p) => p.usage === 'libre')
  }
  if (role === 'enseignant') {
    return PRIORITY_LEVELS.filter((p) => p.usage !== 'libre')
  }
  return PRIORITY_LEVELS
}

export function getDefaultUsageForRole(role) {
  if (role === 'etudiant') return 'libre'
  if (role === 'enseignant') return 'reunion'
  return 'reunion'
}

export const CALENDAR_STATUS_LEGEND = [
  {
    status: 'confirmee',
    label: 'Confirmée',
    borderClass: 'border border-solid border-[var(--color-primary)]',
  },
  {
    status: 'en_attente',
    label: 'En attente',
    borderClass: 'border border-dashed border-[var(--color-text-secondary)]',
  },
  {
    status: 'arbitrage',
    label: 'Arbitrage',
    borderClass: 'border-2 border-solid border-[var(--color-primary)]',
  },
  {
    status: 'annulee',
    label: 'Annulée / bloquée',
    borderClass: 'border border-dotted border-[var(--color-border-strong)] opacity-70',
  },
]
