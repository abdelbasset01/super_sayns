// ---------------------------------------------------------------------------
// Helpers shared by the Dean (Doyen de la faculté) dashboard.
// Presentation only: no Supabase calls here, the page keeps using
// getDoyenDashboard() from src/lib/api.js.
// ---------------------------------------------------------------------------

// Main brand green + 3 harmonious accents for the departments.
export const DEPARTMENT_COLORS = ['#1F6B3F', '#2F6F8F', '#6E5AA6']
// "Faculté – usage commun" is intentionally neutral.
export const NEUTRAL_COLOR = '#6B7280'

const numberFormatter = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 1,
})
const integerFormatter = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 0,
})

export function formatNumber(value) {
  const n = Number(value)
  return Number.isFinite(n) ? numberFormatter.format(n) : '0'
}

export function formatInt(value) {
  const n = Number(value)
  return Number.isFinite(n) ? integerFormatter.format(n) : '0'
}

export function formatHours(value) {
  return `${formatNumber(value)} h`
}

export function formatPercent(value) {
  return `${formatNumber(value)} %`
}

export function entityLabel(row) {
  return row?.entity_kind === 'faculte'
    ? 'Faculté – usage commun'
    : row?.entity_name || 'Département'
}

// Short display name for chart axes/legends, e.g.
// "Département d'Informatique" -> "Informatique".
export function shortEntityName(name = '') {
  return name
    .replace(
      /^Département\s+(?:de\s+la\s+|de\s+l['’]\s*|des\s+|de\s+|d['’]\s*|du\s+)?/i,
      '',
    )
    .trim()
}

// Stable colour per entity: departments cycle through the accents, the
// faculty's shared usage stays neutral.
export function departmentColor(row, index) {
  if (row?.entity_kind === 'faculte') return NEUTRAL_COLOR
  return DEPARTMENT_COLORS[index % DEPARTMENT_COLORS.length]
}

export function colorizeOccupancy(occupancy = []) {
  return occupancy.map((row, index) => ({
    ...row,
    color: departmentColor(row, index),
  }))
}

export function formatWeek(weekStart) {
  if (!weekStart) return ''
  const date = new Date(`${weekStart}T00:00:00`)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function formatSlot(startIso, endIso) {
  if (!startIso || !endIso) return '—'
  const start = new Date(startIso)
  const end = new Date(endIso)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '—'
  const day = start.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
  })
  const from = start.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
  const to = end.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${day} · ${from}–${to}`
}

export function levelLabel(level) {
  return level === 0 ? 'RDC' : `Niveau ${level}`
}

// Totals are always derived from the API payload, never hardcoded.
export function computeKpis(occupancy = [], arbitrages = [], maintenance = []) {
  const totalRooms = occupancy.reduce(
    (sum, row) => sum + (Number(row.room_count) || 0),
    0,
  )
  const totalHours = occupancy.reduce(
    (sum, row) => sum + (Number(row.booked_hours) || 0),
    0,
  )
  const totalCapacity = occupancy.reduce(
    (sum, row) => sum + (Number(row.capacity_hours) || 0),
    0,
  )
  const globalOccupancy =
    totalCapacity > 0 ? (totalHours / totalCapacity) * 100 : 0
  const departmentCount = occupancy.filter(
    (row) => row.entity_kind === 'departement',
  ).length

  return {
    totalRooms,
    totalHours,
    totalCapacity,
    globalOccupancy,
    departmentCount,
    arbitrationCount: (arbitrages || []).length,
    maintenanceCount: (maintenance || []).length,
  }
}

// Rounds a raw maximum up to a "nice" axis bound (1, 2, 2.5, 5, 10 × 10^n).
export function niceAxisMax(rawMax) {
  if (!Number.isFinite(rawMax) || rawMax <= 0) return 1
  const exponent = Math.floor(Math.log10(rawMax))
  const base = 10 ** exponent
  const normalized = rawMax / base
  let nice
  if (normalized <= 1) nice = 1
  else if (normalized <= 2) nice = 2
  else if (normalized <= 2.5) nice = 2.5
  else if (normalized <= 5) nice = 5
  else nice = 10
  return nice * base
}

// Highest-occupancy *department* (the faculty's shared usage is excluded so
// the insight reads "Physique est le département le plus occupé").
export function topDepartment(occupancy = []) {
  const departments = occupancy.filter(
    (row) => row.entity_kind === 'departement',
  )
  if (departments.length === 0) return null
  return departments.reduce((best, row) =>
    Number(row.occupancy_pct) > Number(best.occupancy_pct) ? row : best,
  )
}
