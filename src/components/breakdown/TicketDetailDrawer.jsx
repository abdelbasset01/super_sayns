import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import Button from '../ui/Button'
import StatusBadge from '../ui/StatusBadge'
import { useAuth } from '../../context/AuthContext'
import { overrideTicketUrgency } from '../../lib/api'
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

export default function TicketDetailDrawer({
  ticket,
  onClose,
  onUrgencyUpdated,
}) {
  const { user } = useAuth()
  const [lightboxSrc, setLightboxSrc] = useState('')
  const [appliedOverride, setAppliedOverride] = useState(null)
  const [overrideCode, setOverrideCode] = useState('')
  const [overriding, setOverriding] = useState(false)
  const [overrideError, setOverrideError] = useState('')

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
    setOverrideCode('')
    setOverrideError('')
  }, [ticket?.id, ticket?.ticket_id])

  if (!ticket) return null

  const ticketId = ticket.id || ticket.ticket_id
  const photos = ticket.photo_paths || []
  const rawEvents = ticket.ticket_events || ticket.events || []
  const statusLabel = DB_STATUS_LABELS[ticket.status] || ticket.status
  const effectiveUrgency = appliedOverride?.urgency || ticket.urgency
  const urgencyLabel = toUrgencyLabel(effectiveUrgency)
  const due = dueState(appliedOverride?.due_at || ticket.due_at)
  const priorityRank = appliedOverride?.priority_rank ?? ticket.priority_rank
  const canOverride = ['chef_departement', 'rectorat'].includes(user?.role)

  const handleOverride = async () => {
    const code =
      overrideCode || normalizeUrgencyCode(effectiveUrgency)
    if (!code) return
    setOverriding(true)
    setOverrideError('')
    try {
      const data = await overrideTicketUrgency(ticketId, code)
      if (data?.changed) {
        setAppliedOverride(data)
        onUrgencyUpdated?.(ticketId, data)
      }
      setOverrideCode('')
    } catch (err) {
      setOverrideError(err.message || 'Modification impossible.')
    } finally {
      setOverriding(false)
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
                  {ticket.progress} %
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

            {(ticket.category_name_fr || ticket.assigned_fixer_name !== undefined || ticket.reporter_name) && (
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
                <div>
                  <dt className="text-[11px] text-[var(--color-text-muted)]">
                    Intervenant assigné
                  </dt>
                  <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                    {ticket.assigned_fixer_name || 'Non assigné'}
                  </dd>
                </div>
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
              </dl>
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
