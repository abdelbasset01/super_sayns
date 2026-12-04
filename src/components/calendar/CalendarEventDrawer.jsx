import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, X } from 'lucide-react'
import Button from '../ui/Button'
import PriorityBadge from '../ui/PriorityBadge'
import StatusBadge from '../ui/StatusBadge'

const STATUS_BADGE = {
  confirmee: { label: 'Confirmée', tone: 'success' },
  en_attente: { label: 'En attente', tone: 'warning' },
  arbitrage: { label: 'Arbitrage', tone: 'danger' },
  refusee: { label: 'Refusée', tone: 'danger' },
  annulee: { label: 'Annulée', tone: 'neutral' },
}

function formatSlot(startIso, endIso) {
  const s = new Date(startIso)
  const e = new Date(endIso)
  const datePart = s.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  const startPart = s.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
  const endPart = e.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${datePart} • ${startPart}–${endPart}`
}

export default function CalendarEventDrawer({ booking, user, onClose }) {
  useEffect(() => {
    if (!booking) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [booking, onClose])

  if (!booking) return null

  const canViewDetails =
    booking.requester_id === user?.id ||
    user?.role === 'ats' ||
    user?.role === 'faculte' ||
    user?.role === 'rectorat' ||
    (user?.role === 'chef_departement' && booking.entity_id === user?.entity_id)

  const isManager =
    user?.role === 'ats' ||
    user?.role === 'faculte' ||
    user?.role === 'rectorat' ||
    user?.role === 'chef_departement'

  const canReviewPending =
    isManager &&
    (booking.status === 'en_attente' || booking.status === 'arbitrage')

  const st = STATUS_BADGE[booking.status] || STATUS_BADGE.en_attente

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[var(--color-text-primary)]/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cal-drawer-title"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-[var(--color-border)] bg-[var(--color-bg-surface)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 py-3.5">
          <div className="min-w-0 text-left">
            <h2
              id="cal-drawer-title"
              className="text-sm font-semibold text-[var(--color-text-primary)]"
            >
              Salle {booking.room_code}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              {booking.building_name} • {booking.floor}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau d’événement"
            className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-left text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge usage={booking.usage} />
            <StatusBadge label={st.label} tone={st.tone} />
          </div>

          <dl className="space-y-2.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
            <div>
              <dt className="text-[11px] text-[var(--color-text-muted)]">
                Créneau
              </dt>
              <dd className="mt-0.5 font-medium tabular-nums text-[var(--color-text-primary)]">
                {formatSlot(booking.start_at, booking.end_at)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[var(--color-text-muted)]">
                Salle et bâtiment
              </dt>
              <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                {booking.room_code} — {booking.building_name}
              </dd>
            </div>
            {canViewDetails ? (
              <>
                <div>
                  <dt className="text-[11px] text-[var(--color-text-muted)]">
                    Demandeur
                  </dt>
                  <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                    {booking.requester_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[var(--color-text-muted)]">
                    Objet
                  </dt>
                  <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                    {booking.purpose || 'Occupation planifiée'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[var(--color-text-muted)]">
                    Effectif
                  </dt>
                  <dd className="mt-0.5 font-medium tabular-nums text-[var(--color-text-primary)]">
                    {booking.headcount} personnes
                  </dd>
                </div>
              </>
            ) : (
              <div>
                <dt className="text-[11px] text-[var(--color-text-muted)]">
                  Occupation
                </dt>
                <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                  Occupé
                </dd>
              </div>
            )}
          </dl>

          {booking.flagged && (
            <div className="flex items-start gap-2 rounded border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] p-3 text-[var(--color-status-warning-text)]">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Alerte maintenance</p>
                <p className="mt-0.5">
                  {booking.flag_reason ||
                    'Cette réservation est impactée par une intervention technique.'}
                </p>
              </div>
            </div>
          )}
        </div>

        {canReviewPending && (
          <div className="border-t border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 py-3 text-right">
            <Link to="/demandes-a-valider">
              <Button variant="primary" size="sm">
                Aller à Demandes à valider
              </Button>
            </Link>
          </div>
        )}
      </aside>
    </div>
  )
}
