import { useEffect, useState } from 'react'
import { CalendarClock, CheckCircle2, X } from 'lucide-react'
import Button from '../ui/Button'
import StatusBadge from '../ui/StatusBadge'
import { useAuth } from '../../context/AuthContext'
import {
  acceptIntervention,
  getTicketAcceptance,
  overrideTicketUrgency,
  planIntervention,
  updateTicketProgress,
} from '../../lib/api'
import {
  URGENCY_LABELS,
  dueState,
  formatDueAt,
  normalizeUrgencyCode,
  urgencyLabel as toUrgencyLabel,
  urgencyTone,
} from '../../lib/ticketPriority'
import { PhotoLightbox, SignedTicketThumbnail } from './PhotoLightbox'

const STATUS_TONE = {
  Signalé: 'warning',
  Planifié: 'neutral',
  'En cours': 'warning',
  Résolu: 'success',
  Clôturé: 'success',
}

const DB_STATUS_LABELS = {
  signale: 'Signalé',
  planifie: 'Planifié',
  en_cours: 'En cours',
  resolu: 'Résolu',
  clos: 'Clôturé',
}

function formatDateLabel(value) {
  if (!value) return ''
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime()) || String(value).includes('/')) {
    return String(value)
  }
  return parsed.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function toDatetimeLocalValue(iso, fallbackHoursFromNow = 0) {
  const d = iso ? new Date(iso) : new Date(Date.now() + fallbackHoursFromNow * 3600 * 1000)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function InterventionScheduleForm({ ticket, ticketId, onPlanned }) {
  const existingProvider = ticket.provider || ''
  const hasExistingPlan = Boolean(ticket.planned_start || ticket.planned_end)
  const isInternalDefault =
    !existingProvider ||
    existingProvider.toLowerCase().includes('interne')

  const [startAt, setStartAt] = useState(() =>
    toDatetimeLocalValue(ticket.planned_start, 24),
  )
  const [endAt, setEndAt] = useState(() =>
    toDatetimeLocalValue(ticket.planned_end, 26),
  )
  const [providerKind, setProviderKind] = useState(
    isInternalDefault ? 'interne' : 'externe',
  )
  const [providerName, setProviderName] = useState(
    existingProvider || 'Maintenance interne ATS',
  )
  const [quote, setQuote] = useState(
    ticket.quote != null ? String(ticket.quote) : '',
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const handleKindChange = (kind) => {
    setProviderKind(kind)
    if (kind === 'interne') {
      setProviderName('Maintenance interne ATS')
    } else if (providerName === 'Maintenance interne ATS') {
      setProviderName('')
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setFeedback('')
    setSaving(true)
    try {
      const data = await planIntervention(ticketId, {
        startAt,
        endAt,
        provider: providerName,
        quote,
      })
      const impactedCount = Array.isArray(data?.impacted)
        ? data.impacted.length
        : 0
      const action = hasExistingPlan ? 'Planification mise à jour' : 'Intervention planifiée'
      setFeedback(
        impactedCount > 0
          ? `${action}. Le déclarant a été notifié (${impactedCount} réservation${impactedCount > 1 ? 's' : ''} impactée${impactedCount > 1 ? 's' : ''}).`
          : `${action}. Le ticket est passé en statut « Planifié » et le déclarant a été notifié.`,
      )
      onPlanned?.(ticketId, data)
    } catch (err) {
      setError(err.message || 'Impossible de planifier l’intervention.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 text-xs">
      <h3 className="flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
        <CalendarClock className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
        {hasExistingPlan ? 'Modifier la planification' : 'Planifier l’intervention'}
      </h3>
      <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
        {hasExistingPlan
          ? 'Modifiez le créneau, le prestataire ou le devis. Les réservations qui ne sont plus impactées seront automatiquement débloquées.'
          : 'Définissez le créneau, le prestataire (interne ou externe) et le devis éventuel. Le déclarant sera notifié automatiquement.'}
      </p>

      <form onSubmit={handleSubmit} className="mt-2.5 space-y-2.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
              Début d’intervention
            </span>
            <input
              type="datetime-local"
              required
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
              Fin d’intervention
            </span>
            <input
              type="datetime-local"
              required
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
              className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <span className="block text-[11px] font-medium text-[var(--color-text-secondary)]">
            Prestataire
          </span>
          <div className="flex flex-wrap gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--color-text-primary)]">
              <input
                type="radio"
                name={`provider-kind-${ticketId}`}
                checked={providerKind === 'interne'}
                onChange={() => handleKindChange('interne')}
                className="accent-[var(--color-primary)]"
              />
              Interne (ATS)
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--color-text-primary)]">
              <input
                type="radio"
                name={`provider-kind-${ticketId}`}
                checked={providerKind === 'externe'}
                onChange={() => handleKindChange('externe')}
                className="accent-[var(--color-primary)]"
              />
              Prestataire externe
            </label>
          </div>
          <input
            type="text"
            required
            value={providerName}
            onChange={(e) => setProviderName(e.target.value)}
            placeholder={
              providerKind === 'interne'
                ? 'Maintenance interne ATS'
                : 'Nom du prestataire externe (ex. Sté ÉlecPlus)'
            }
            aria-label="Nom du prestataire"
            className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
          />
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
            Devis (DA, optionnel)
          </span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            placeholder="Ex. : 18000"
            className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--color-text-primary)]"
          />
        </label>

        {error && (
          <p
            role="alert"
            className="text-[11px] font-medium text-[var(--color-status-danger-text)]"
          >
            {error}
          </p>
        )}
        {feedback && (
          <p
            role="status"
            className="text-[11px] font-medium text-[var(--color-status-success-text)]"
          >
            {feedback}
          </p>
        )}

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={saving}
          >
            {saving
              ? 'Planification...'
              : hasExistingPlan
                ? 'Enregistrer la planification'
                : 'Planifier l’intervention'}
          </Button>
        </div>
      </form>
    </section>
  )
}

function TicketProgressForm({
  ticket,
  ticketId,
  effectiveStatus,
  onUpdated,
  acceptedAt,
}) {
  const [finalCost, setFinalCost] = useState(
    ticket.final_cost != null ? String(ticket.final_cost) : '',
  )
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const isAlreadyResolved = ['resolu', 'Résolu'].includes(effectiveStatus)
  const needsAcceptance = isAlreadyResolved && !acceptedAt

  const handleResolve = async (event) => {
    event.preventDefault()
    setError('')
    setFeedback('')
    setSaving(true)
    const nextStatus = isAlreadyResolved ? 'clos' : 'resolu'
    const defaultNote = isAlreadyResolved
      ? 'Ticket clôturé après vérification'
      : 'Panne réparée et vérifiée'
    try {
      const data = await updateTicketProgress(ticketId, {
        progress: 100,
        status: nextStatus,
        note: note.trim() || defaultNote,
        finalCost,
      })
      setNote('')
      setFeedback(
        nextStatus === 'clos'
          ? 'Ticket clôturé (100 %).'
          : 'Ticket marqué comme résolu (100 %). Le déclarant a été notifié et la salle est de nouveau disponible.',
      )
      onUpdated?.(ticketId, data)
    } catch (err) {
      setError(err.message || 'Impossible de mettre à jour le ticket.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 text-xs">
      <h3 className="flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
        Résolution de la panne
      </h3>
      <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
        Cliquez ci-dessous lorsque la réparation est terminée à 100 %.
      </p>

      {needsAcceptance && (
        <p className="mt-1.5 rounded border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] px-2 py-1.5 text-[11px] font-medium text-[var(--color-status-warning-text)]">
          La réception des travaux par le déclarant est requise avant la clôture définitive.
        </p>
      )}
      {isAlreadyResolved && acceptedAt && (
        <p className="mt-1.5 text-[11px] font-medium text-[var(--color-status-success-text)]">
          Travaux réceptionnés le {formatDateLabel(acceptedAt)}.
        </p>
      )}

      <form onSubmit={handleResolve} className="mt-2.5 space-y-2.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
              Coût final (DA, optionnel)
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={finalCost}
              onChange={(e) => setFinalCost(e.target.value)}
              placeholder={
                ticket.quote != null
                  ? `Devis : ${ticket.quote}`
                  : 'Ex. : 15000'
              }
              className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--color-text-primary)]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
              Note (optionnel)
            </span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex. : Réparation vérifiée"
              className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
            />
          </label>
        </div>

        {error && (
          <p
            role="alert"
            className="text-[11px] font-medium text-[var(--color-status-danger-text)]"
          >
            {error}
          </p>
        )}
        {feedback && (
          <p
            role="status"
            className="text-[11px] font-medium text-[var(--color-status-success-text)]"
          >
            {feedback}
          </p>
        )}

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={saving || needsAcceptance}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {saving
              ? 'Enregistrement...'
              : needsAcceptance
                ? 'En attente de réception'
                : isAlreadyResolved
                  ? 'Clôturer le ticket'
                  : 'Marquer comme résolu (100 %)'}
          </Button>
        </div>
      </form>
    </section>
  )
}

export default function TicketDetailDrawer({
  ticket,
  onClose,
  onUrgencyUpdated,
  onInterventionPlanned,
  onProgressUpdated,
}) {
  const { user } = useAuth()
  const [lightboxSrc, setLightboxSrc] = useState('')
  const [appliedOverride, setAppliedOverride] = useState(null)
  const [appliedPlan, setAppliedPlan] = useState(null)
  const [planNotice, setPlanNotice] = useState('')
  const [impactedBookings, setImpactedBookings] = useState([])
  const [appliedProgress, setAppliedProgress] = useState(null)
  const [overrideCode, setOverrideCode] = useState('')
  const [overrideReason, setOverrideReason] = useState('')
  const [overriding, setOverriding] = useState(false)
  const [overrideError, setOverrideError] = useState('')
  const [appliedAcceptance, setAppliedAcceptance] = useState(null)
  const [accepting, setAccepting] = useState(false)
  const [acceptError, setAcceptError] = useState('')

  useEffect(() => {
    if (!ticket) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !lightboxSrc) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [ticket, lightboxSrc, onClose])

  useEffect(() => {
    setAppliedOverride(null)
    setAppliedPlan(null)
    setPlanNotice('')
    setImpactedBookings([])
    setAppliedProgress(null)
    setOverrideCode('')
    setOverrideReason('')
    setOverrideError('')
    setAppliedAcceptance(null)
    setAcceptError('')
    setAccepting(false)

    const currentTicketId = ticket?.id || ticket?.ticket_id
    if (!currentTicketId) return undefined

    let active = true
    getTicketAcceptance(currentTicketId)
      .then((data) => {
        if (active) setAppliedAcceptance(data)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [ticket?.id, ticket?.ticket_id])

  if (!ticket) return null

  const ticketId = ticket.id || ticket.ticket_id
  const photos = ticket.photo_paths || []
  const rawEvents = ticket.ticket_events || ticket.events || []
  const effectiveStatus =
    appliedProgress?.status || appliedPlan?.status || ticket.status
  const statusLabel = DB_STATUS_LABELS[effectiveStatus] || effectiveStatus
  const effectiveProgress = appliedProgress?.progress ?? ticket.progress ?? 0
  const effectiveUrgency = appliedOverride?.urgency || ticket.urgency
  const urgencyLabel = toUrgencyLabel(effectiveUrgency)
  const due = dueState(
    appliedOverride?.due_at || ticket.due_at,
    undefined,
    effectiveStatus,
  )
  const priorityRank = appliedOverride?.priority_rank ?? ticket.priority_rank
  const isStudent = user?.role === 'etudiant'
  const hideCosts = isStudent || user?.role === 'enseignant'
  const effectiveProvider = hideCosts
    ? null
    : appliedPlan?.provider ?? ticket.provider
  const effectiveQuote = hideCosts ? null : appliedPlan?.quote ?? ticket.quote
  const effectiveFinalCost = hideCosts
    ? null
    : appliedProgress?.final_cost ?? ticket.final_cost
  const effectivePlannedStart = appliedPlan?.planned_start ?? ticket.planned_start
  const effectivePlannedEnd = appliedPlan?.planned_end ?? ticket.planned_end
  const canOverride = ['chef_departement', 'rectorat'].includes(user?.role)
  const normalizedStatus = String(effectiveStatus || '').trim().toLowerCase()
  const isResolved = ['resolu', 'résolu'].includes(normalizedStatus)
  const acceptedAt =
    appliedProgress?.accepted_at ??
    appliedAcceptance?.accepted_at ??
    ticket.accepted_at ??
    null
  const isReporter = Boolean(
    user?.id &&
      ticket.reporter_id &&
      String(ticket.reporter_id) === String(user.id),
  )
  const canSchedule =
    user?.role === 'ats' &&
    ['signale', 'signalé', 'planifie', 'planifié'].includes(normalizedStatus)
  const canUpdateProgress =
    user?.role === 'ats' &&
    !['clos', 'clôturé'].includes(normalizedStatus)

  const handleOverride = async () => {
    const code =
      overrideCode || normalizeUrgencyCode(effectiveUrgency)
    if (!code) return
    setOverriding(true)
    setOverrideError('')
    try {
      const data = await overrideTicketUrgency(
        ticketId,
        code,
        overrideReason.trim() || null,
      )
      if (data?.changed) {
        setAppliedOverride(data)
        onUrgencyUpdated?.(ticketId, data)
      }
      setOverrideCode('')
      setOverrideReason('')
    } catch (err) {
      setOverrideError(err.message || 'Modification impossible.')
    } finally {
      setOverriding(false)
    }
  }
  const handleAcceptWorks = async (event) => {
    event.preventDefault()
    setAcceptError('')
    setAccepting(true)
    try {
      const data = await acceptIntervention(ticketId)
      setAppliedAcceptance(data)
    } catch (err) {
      setAcceptError(err.message || 'Impossible d’enregistrer la réception.')
    } finally {
      setAccepting(false)
    }
  }

  const roomLabel =
    ticket.room_label ||
    [
      ticket.room_code,
      ticket.building_name,
      ticket.room_level === 0
        ? 'RDC'
        : ticket.room_level != null
          ? `Étage ${ticket.room_level}`
          : null,
    ]
      .filter(Boolean)
      .join(', ')

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex justify-end bg-[var(--color-text-primary)]/40"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-ticket-title"
        onClick={onClose}
      >
        <aside
          className="flex h-full w-full max-w-md flex-col border-l border-[var(--color-border)] bg-[var(--color-bg-surface)]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* En-tête panneau */}
          <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 py-3.5">
            <div className="min-w-0 text-left">
              <p
                id="drawer-ticket-title"
                className="text-sm font-semibold tabular-nums text-[var(--color-text-primary)]"
              >
                Signalement {ticket.ticket_number}
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                {roomLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer le panneau de détail"
              className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Contenu défilant */}
          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 text-left">
            {/* Métadonnées */}
            <div className="grid grid-cols-2 gap-2 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-[var(--color-text-muted)]">Urgence</p>
                <div className="mt-1">
                  <StatusBadge
                    label={urgencyLabel}
                    tone={urgencyTone(effectiveUrgency)}
                  />
                </div>
              </div>
              <div>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  Échéance
                </p>
                <p
                  className={`mt-1 font-medium tabular-nums ${
                    due === 'overdue'
                      ? 'text-[var(--color-status-danger-text)]'
                      : due === 'soon'
                        ? 'text-[var(--color-status-warning-text)]'
                        : 'text-[var(--color-text-primary)]'
                  }`}
                >
                  {due === 'overdue' ? 'En retard · ' : ''}
                  {formatDueAt(appliedOverride?.due_at || ticket.due_at) || '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--color-text-muted)]">Statut</p>
                <div className="mt-1">
                  <StatusBadge
                    label={statusLabel}
                    tone={STATUS_TONE[statusLabel] || 'neutral'}
                  />
                </div>
              </div>
              <div>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  Progression
                </p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                  {effectiveProgress} %
                </p>
              </div>
            </div>

            {canOverride && (
              <section className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 text-xs">
                <h3 className="font-semibold text-[var(--color-text-primary)]">
                  Override administrateur
                </h3>
                <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                  L’urgence est calculée depuis la catégorie. Une modification
                  manuelle est journalisée (ancienne et nouvelle valeur).
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label htmlFor="override-urgency" className="sr-only">
                    Nouvelle urgence
                  </label>
                  <select
                    id="override-urgency"
                    value={
                      overrideCode || normalizeUrgencyCode(effectiveUrgency)
                    }
                    onChange={(e) => setOverrideCode(e.target.value)}
                    className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
                  >
                    {Object.entries(URGENCY_LABELS).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Motif (optionnel)"
                    aria-label="Motif de la modification d'urgence"
                    className="min-w-[140px] flex-1 rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={overriding}
                    onClick={handleOverride}
                  >
                    {overriding ? 'Enregistrement...' : 'Appliquer'}
                  </Button>
                </div>
                {overrideError && (
                  <p
                    role="alert"
                    className="mt-1.5 text-[11px] font-medium text-[var(--color-status-danger-text)]"
                  >
                    {overrideError}
                  </p>
                )}
              </section>
            )}

            {(ticket.category_name_fr ||
              ticket.assigned_fixer_name !== undefined ||
              ticket.reporter_name ||
              effectiveProvider ||
              effectivePlannedStart) && (
              <dl className="grid grid-cols-1 gap-2.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 text-xs sm:grid-cols-2">
                {ticket.category_name_fr && (
                  <div>
                    <dt className="text-[11px] text-[var(--color-text-muted)]">
                      Catégorie
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                      {ticket.category_name_fr}
                    </dd>
                  </div>
                )}
                {priorityRank != null && (
                  <div>
                    <dt className="text-[11px] text-[var(--color-text-muted)]">
                      Priorité
                    </dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-[var(--color-text-primary)]">
                      n° {priorityRank}
                      {ticket.safety_hazard
                        ? ' · verre cassé / danger immédiat'
                        : ''}
                    </dd>
                  </div>
                )}
                {!isStudent && (
                  <div>
                    <dt className="text-[11px] text-[var(--color-text-muted)]">
                      Intervenant assigné
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                      {ticket.assigned_fixer_name || 'Non assigné'}
                    </dd>
                  </div>
                )}
                {ticket.reporter_name && (
                  <div>
                    <dt className="text-[11px] text-[var(--color-text-muted)]">
                      Déclaré par
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                      {ticket.reporter_name}
                    </dd>
                  </div>
                )}
                {effectiveProvider && (
                  <div>
                    <dt className="text-[11px] text-[var(--color-text-muted)]">
                      Prestataire
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                      {effectiveProvider}
                    </dd>
                  </div>
                )}
                {effectivePlannedStart && (
                  <div>
                    <dt className="text-[11px] text-[var(--color-text-muted)]">
                      Intervention planifiée
                    </dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-[var(--color-text-primary)]">
                      {formatDateLabel(effectivePlannedStart)}
                      {effectivePlannedEnd
                        ? ` → ${formatDateLabel(effectivePlannedEnd)}`
                        : ''}
                    </dd>
                  </div>
                )}
                {effectiveQuote != null && (
                  <div>
                    <dt className="text-[11px] text-[var(--color-text-muted)]">
                      Devis
                    </dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-[var(--color-text-primary)]">
                      {Number(effectiveQuote).toLocaleString('fr-FR')} DA
                    </dd>
                  </div>
                )}
                {effectiveFinalCost != null && (
                  <div>
                    <dt className="text-[11px] text-[var(--color-text-muted)]">
                      Coût final
                    </dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-[var(--color-text-primary)]">
                      {Number(effectiveFinalCost).toLocaleString('fr-FR')} DA
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {planNotice && (
              <div
                role="status"
                className="space-y-1.5 rounded border border-[var(--color-status-success-border)] bg-[var(--color-status-success-bg)] px-3 py-2 text-xs text-[var(--color-status-success-text)]"
              >
                <p className="font-medium">{planNotice}</p>
                {impactedBookings.length > 0 && (
                  <ul className="space-y-1 border-t border-[var(--color-status-success-border)]/60 pt-1.5 text-[11px]">
                    {impactedBookings.map((imp) => (
                      <li key={imp.booking_id}>
                        <span className="font-semibold">
                          Réservation #{imp.booking_id}
                        </span>
                        {imp.requester_name ? ` (${imp.requester_name})` : ''}
                        {Array.isArray(imp.alternatives) &&
                        imp.alternatives.length > 0
                          ? ` — Alternatives proposées : ${imp.alternatives.map((a) => a.code).join(', ')}`
                          : ' — Aucune alternative automatique disponible'}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {canSchedule && (
              <InterventionScheduleForm
                key={ticketId}
                ticket={{
                  ...ticket,
                  provider: effectiveProvider,
                  quote: effectiveQuote,
                  planned_start: effectivePlannedStart,
                  planned_end: effectivePlannedEnd,
                }}
                ticketId={ticketId}
                onPlanned={(id, data) => {
                  const impacted = Array.isArray(data?.impacted)
                    ? data.impacted
                    : []
                  setAppliedPlan(data)
                  setImpactedBookings(impacted)
                  setPlanNotice(
                    impacted.length > 0
                      ? `Intervention planifiée. Salle mise en maintenance et ${impacted.length} réservation${impacted.length > 1 ? 's' : ''} impactée${impacted.length > 1 ? 's' : ''} signalée${impacted.length > 1 ? 's' : ''}.`
                      : 'Intervention planifiée. Le ticket est passé en statut « Planifié » et le déclarant a été notifié.',
                  )
                  onInterventionPlanned?.(id, data)
                }}
              />
            )}

            {canUpdateProgress && (
              <TicketProgressForm
                key={`progress-${ticketId}`}
                ticket={{
                  ...ticket,
                  progress: effectiveProgress,
                  quote: effectiveQuote,
                  final_cost: effectiveFinalCost,
                }}
                ticketId={ticketId}
                effectiveStatus={effectiveStatus}
                acceptedAt={acceptedAt}
                onUpdated={(id, data) => {
                  setAppliedProgress(data)
                  onProgressUpdated?.(id, data)
                }}
              />
            )}

            {(acceptedAt || (isReporter && isResolved)) && (
              <section className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 text-xs">
                <h3 className="flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-[var(--color-primary)]"
                    aria-hidden="true"
                  />
                  Réception des travaux
                </h3>

                {acceptedAt ? (
                  <p className="mt-1.5 text-[11px] font-medium text-[var(--color-status-success-text)]">
                    Travaux réceptionnés le {formatDateLabel(acceptedAt)}.
                  </p>
                ) : isReporter && isResolved ? (
                  <form onSubmit={handleAcceptWorks} className="mt-2.5 space-y-2">
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      Confirmez que la réparation est conforme avant la clôture
                      définitive du ticket.
                    </p>
                    {acceptError && (
                      <p
                        role="alert"
                        className="text-[11px] font-medium text-[var(--color-status-danger-text)]"
                      >
                        {acceptError}
                      </p>
                    )}
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={accepting}
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        {accepting
                          ? 'Enregistrement...'
                          : 'Réceptionner les travaux'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[var(--color-text-secondary)]">
                    En attente de la réception par le déclarant.
                  </p>
                )}
              </section>
            )}

            {/* Description */}
            <section>
              <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
                Description de la panne
              </h3>
              <p className="mt-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 text-xs leading-relaxed text-[var(--color-text-primary)]">
                {ticket.description}
              </p>
              <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                Déclaré le {formatDateLabel(ticket.created_at)}
              </p>
            </section>

            {/* Photos */}
            <section>
              <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
                Photos jointes ({photos.length})
              </h3>
              {photos.length === 0 ? (
                <p className="mt-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2.5 text-xs text-[var(--color-text-secondary)]">
                  Aucune photo jointe à ce signalement.
                </p>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {photos.map((path, idx) => (
                    <SignedTicketThumbnail
                      key={path}
                      ticketId={ticketId}
                      photoPath={path}
                      alt={`Photo ${idx + 1} du signalement ${ticket.ticket_number}`}
                      className="h-28 w-full"
                      onOpen={(src) => setLightboxSrc(src)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Chronologie verticale */}
            <section>
              <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
                Suivi de l’intervention
              </h3>
              {rawEvents.length === 0 ? (
                <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
                  Aucun événement enregistré.
                </p>
              ) : (
                <ol className="mt-3 space-y-0">
                  {rawEvents.map((ev, index) => {
                    const isLast = index === rawEvents.length - 1
                    const evStatus = DB_STATUS_LABELS[ev.status] || ev.status
                    const evTime = ev.timestamp || formatDateLabel(ev.created_at)
                    return (
                      <li key={ev.id} className="relative flex gap-3 pb-4 last:pb-0">
                        <div className="flex flex-col items-center">
                          <span
                            aria-hidden="true"
                            className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full border border-[var(--color-primary)] bg-[var(--color-primary)]"
                          />
                          {!isLast && (
                            <span
                              aria-hidden="true"
                              className="mt-1 w-px flex-1 bg-[var(--color-border)]"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 pb-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <StatusBadge
                              label={evStatus}
                              tone={STATUS_TONE[evStatus] || 'neutral'}
                            />
                            <span className="text-[11px] tabular-nums text-[var(--color-text-muted)]">
                              {evTime}
                            </span>
                          </div>
                          {ev.note && (
                            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                              {ev.note}
                            </p>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </section>
          </div>
        </aside>
      </div>

      <PhotoLightbox
        src={lightboxSrc}
        alt={`Photo du signalement ${ticket.ticket_number}`}
        onClose={() => setLightboxSrc('')}
      />
    </>
  )
}
