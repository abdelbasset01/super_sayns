import { useEffect } from 'react'
import { X } from 'lucide-react'
import StatusBadge from '../ui/StatusBadge'
import { resolveBreakdownPhotoUrl } from '../../lib/api'

const URGENCY_TONE = {
  Faible: 'neutral',
  Normale: 'neutral',
  Haute: 'warning',
  Critique: 'danger',
}

const STATUS_TONE = {
  Signalé: 'warning',
  Planifié: 'neutral',
  'En cours': 'warning',
  Résolu: 'success',
}

export default function TicketDetailDrawer({ ticket, onClose }) {
  useEffect(() => {
    if (!ticket) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [ticket, onClose])

  if (!ticket) return null

  const photos = ticket.photo_paths || []
  const events = ticket.ticket_events || []

  return (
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
              {ticket.room_label}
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
          <div className="grid grid-cols-3 gap-2 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3 text-xs">
            <div>
              <p className="text-[11px] text-[var(--color-text-muted)]">Urgence</p>
              <div className="mt-1">
                <StatusBadge
                  label={ticket.urgency}
                  tone={URGENCY_TONE[ticket.urgency] || 'neutral'}
                />
              </div>
            </div>
            <div>
              <p className="text-[11px] text-[var(--color-text-muted)]">Statut</p>
              <div className="mt-1">
                <StatusBadge
                  label={ticket.status}
                  tone={STATUS_TONE[ticket.status] || 'neutral'}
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

          {/* Description */}
          <section>
            <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
              Description de la panne
            </h3>
            <p className="mt-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 text-xs leading-relaxed text-[var(--color-text-primary)]">
              {ticket.description}
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
              Déclaré le {ticket.created_at}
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
                {photos.map((path, idx) => {
                  const src = resolveBreakdownPhotoUrl(path)
                  return (
                    <a
                      key={path}
                      href={src}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)]"
                    >
                      <img
                        src={src}
                        alt={`Photo ${idx + 1} du signalement ${ticket.ticket_number}`}
                        className="h-28 w-full object-cover"
                      />
                    </a>
                  )
                })}
              </div>
            )}
          </section>

          {/* Chronologie verticale */}
          <section>
            <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
              Suivi de l’intervention
            </h3>
            {events.length === 0 ? (
              <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
                Aucun événement enregistré.
              </p>
            ) : (
              <ol className="mt-3 space-y-0">
                {events.map((ev, index) => {
                  const isLast = index === events.length - 1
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
                            label={ev.status}
                            tone={STATUS_TONE[ev.status] || 'neutral'}
                          />
                          <span className="text-[11px] tabular-nums text-[var(--color-text-muted)]">
                            {ev.timestamp}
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
  )
}
