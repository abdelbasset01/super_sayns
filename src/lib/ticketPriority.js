// Client-side mirror of the authoritative configuration stored in
// `maintenance_categories` (priority_rank, default_urgency,
// target_response_hours). Kept in sync by migration 005 and used only for
// live previews, mock data and display. The database always computes the
// real values server-side.
export const CATEGORY_PRIORITY = {
  electrical: { rank: 1, urgency: 'critique', targetHours: 0 },
  locks_access: { rank: 2, urgency: 'critique', targetHours: 0 },
  building_plumbing: { rank: 3, urgency: 'haute', targetHours: 24 },
  hvac: { rank: 4, urgency: 'haute', targetHours: 24 },
  lab_sports: { rank: 5, urgency: 'haute', targetHours: 24 },
  audiovisual: { rank: 6, urgency: 'normale', targetHours: 72 },
  it_network: { rank: 7, urgency: 'normale', targetHours: 72 },
  carpentry_glazing: { rank: 8, urgency: 'faible', targetHours: 168 },
}

export const CATEGORY_META = [
  { code: 'electrical', name_fr: 'Électricité & Éclairage' },
  { code: 'locks_access', name_fr: 'Serrurerie & Contrôle d’accès' },
  { code: 'building_plumbing', name_fr: 'Bâtiment, Murs, Sols & Plomberie' },
  { code: 'hvac', name_fr: 'Climatisation & CVC' },
  { code: 'lab_sports', name_fr: 'Équipements Labos & Sport' },
  { code: 'audiovisual', name_fr: 'Audiovisuel & Multimédia' },
  { code: 'it_network', name_fr: 'Informatique & Réseau' },
  { code: 'carpentry_glazing', name_fr: 'Menuiserie, Mobilier & Vitrerie' },
].map((item) => ({
  ...item,
  priority_rank: CATEGORY_PRIORITY[item.code].rank,
  default_urgency: CATEGORY_PRIORITY[item.code].urgency,
  target_response_hours: CATEGORY_PRIORITY[item.code].targetHours,
}))

export const URGENCY_LABELS = {
  faible: 'Faible',
  normale: 'Normale',
  haute: 'Haute',
  critique: 'Critique',
}

// Critique red, Haute orange, Normale blue, Faible gray.
export const URGENCY_TONE = {
  critique: 'danger',
  haute: 'warning',
  normale: 'info',
  faible: 'neutral',
}

export const URGENCY_RESPONSE_LABEL = {
  critique: 'Immédiat',
  haute: 'Sous 24 h',
  normale: 'Sous 3 jours',
  faible: 'Sous 7 jours',
}

export const GLASS_HAZARD_CATEGORY = 'carpentry_glazing'

export function normalizeUrgencyCode(value) {
  if (!value) return ''
  const key = String(value).trim().toLowerCase()
  return URGENCY_LABELS[key] ? key : ''
}

export function urgencyLabel(value) {
  const code = normalizeUrgencyCode(value)
  return URGENCY_LABELS[code] || (value ? String(value) : '')
}

export function urgencyTone(value) {
  const code = normalizeUrgencyCode(value)
  return URGENCY_TONE[code] || 'neutral'
}

export function isGlassHazardCategory(category) {
  return category?.code === GLASS_HAZARD_CATEGORY
}

// Resolve the effective priority for a category object coming from
// list_maintenance_categories() (DB values win) or a code (client fallback).
export function categoryPriority(category) {
  if (!category) {
    return { rank: 99, urgency: 'normale', targetHours: 72 }
  }
  const code = typeof category === 'string' ? category : category.code
  const fallback = CATEGORY_PRIORITY[code] || {
    rank: 99,
    urgency: 'normale',
    targetHours: 72,
  }
  return {
    rank: category.priority_rank ?? fallback.rank,
    urgency: normalizeUrgencyCode(category.default_urgency) || fallback.urgency,
    targetHours: category.target_response_hours ?? fallback.targetHours,
  }
}

// Live preview shown before saving. The glass/safety exception can only
// escalate carpentry & glazing to critique / rank 1 / immediate.
export function previewTicketPriority(category, safetyHazard = false) {
  const base = categoryPriority(category)
  if (safetyHazard && isGlassHazardCategory(category)) {
    return { rank: 1, urgency: 'critique', targetHours: 0, escalated: true }
  }
  return { ...base, escalated: false }
}

export function addHours(date, hours) {
  return new Date(new Date(date).getTime() + Number(hours || 0) * 3600 * 1000)
}

export function computeDueAt(createdAt, targetHours) {
  return addHours(createdAt || new Date(), targetHours)
}

export function formatDueAt(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function isClosedTicketStatus(status) {
  if (!status) return false
  const normalized = String(status).trim().toLowerCase()
  return ['resolu', 'résolu', 'clos', 'clôturé', 'cloture'].includes(normalized)
}

// Returns: 'overdue' | 'soon' (within the next 24h) | 'normal'
export function dueState(value, now = new Date(), status = null) {
  if (!value || isClosedTicketStatus(status)) return 'normal'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'normal'
  const diff = date.getTime() - now.getTime()
  if (diff < 0) return 'overdue'
  if (diff <= 24 * 3600 * 1000) return 'soon'
  return 'normal'
}

export function sortTicketsByPriority(tickets = []) {
  return [...tickets].sort((a, b) => {
    const rankDiff = (a.priority_rank ?? 99) - (b.priority_rank ?? 99)
    if (rankDiff !== 0) return rankDiff
    const timeA = a.created_at ? new Date(a.created_at).getTime() : 0
    const timeB = b.created_at ? new Date(b.created_at).getTime() : 0
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeA - timeB
    }
    return Number(a.ticket_id ?? a.id ?? 0) - Number(b.ticket_id ?? b.id ?? 0)
  })
}

export function sortTicketsByCreatedAt(tickets = []) {
  return [...tickets].sort((a, b) => {
    const timeA = a.created_at ? new Date(a.created_at).getTime() : 0
    const timeB = b.created_at ? new Date(b.created_at).getTime() : 0
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeB - timeA
    }

    const idA = a.ticket_id ?? a.id ?? 0
    const idB = b.ticket_id ?? b.id ?? 0
    const numericIdA = Number(idA)
    const numericIdB = Number(idB)
    if (Number.isFinite(numericIdA) && Number.isFinite(numericIdB)) {
      return numericIdB - numericIdA
    }
    return String(idB).localeCompare(String(idA), undefined, { numeric: true })
  })
}
