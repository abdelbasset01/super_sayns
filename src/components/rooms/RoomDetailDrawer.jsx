import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import Button from '../ui/Button'
import PriorityBadge from '../ui/PriorityBadge'
import StatusBadge from '../ui/StatusBadge'
import { useAuth } from '../../context/AuthContext'
import {
  getRoomMaintenanceHistory,
  getRoomUpcomingBookings,
} from '../../lib/api'

const AVAILABILITY_BADGE = {
  libre: { label: 'Libre', tone: 'success' },
  occupe: { label: 'Occupée', tone: 'danger' },
  maintenance: { label: 'En maintenance', tone: 'neutral' },
}

const BOOKING_STATUS_BADGE = {
  confirmee: { label: 'Confirmée', tone: 'success' },
  en_attente: { label: 'En attente', tone: 'warning' },
  refusee: { label: 'Refusée', tone: 'danger' },
  annulee: { label: 'Annulée', tone: 'neutral' },
  arbitrage: { label: 'Arbitrage', tone: 'warning' },
}

const MAINTENANCE_STATUS_BADGE = {
  Signalé: { label: 'Signalé', tone: 'warning' },
  Planifié: { label: 'Planifié', tone: 'neutral' },
  'En cours': { label: 'En cours', tone: 'warning' },
  Résolu: { label: 'Résolu', tone: 'success' },
  Clôturé: { label: 'Clôturé', tone: 'success' },
}

function formatSlot(startIso, endIso) {
  const start = new Date(startIso)
  const end = new Date(endIso)
  const dateStr = start.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
  })
  const startTime = start.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
  const endTime = end.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${dateStr} • ${startTime}–${endTime}`
}

function formatHistoryDay(value) {
  if (!value) return ''
  if (String(value).includes('/')) return String(value)
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return String(value)
  return parsed.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export default function RoomDetailDrawer({ room, onClose, onBook }) {
  const { user } = useAuth()
  const isStudent = user?.role === 'etudiant'
  const currentRoomId = room?.room_id
  const [bookingsState, setBookingsState] = useState({
    roomId: null,
    rows: [],
  })
  const [historyState, setHistoryState] = useState({
    roomId: null,
    data: null,
  })
  const [showAllHistory, setShowAllHistory] = useState(false)

  useEffect(() => {
    if (!currentRoomId) return undefined
    let active = true
    getRoomUpcomingBookings(currentRoomId, user?.role).then((rows) => {
      if (active) {
        setBookingsState({ roomId: currentRoomId, rows })
      }
    })
    return () => {
      active = false
    }
  }, [currentRoomId, user?.role])

  useEffect(() => {
    if (!currentRoomId) return undefined
    let active = true
    setShowAllHistory(false)
    getRoomMaintenanceHistory(currentRoomId).then((data) => {
      if (active) {
        setHistoryState({ roomId: currentRoomId, data })
      }
    })
    return () => {
      active = false
    }
  }, [currentRoomId])

  const loadingBookings = Boolean(currentRoomId && bookingsState.roomId !== currentRoomId)
  const bookings = bookingsState.roomId === currentRoomId ? bookingsState.rows : []
  const loadingHistory = Boolean(currentRoomId && historyState.roomId !== currentRoomId)
  const history = historyState.roomId === currentRoomId ? historyState.data : null
  const historyTickets = history?.tickets || []
  const visibleHistory = showAllHistory
    ? historyTickets
    : historyTickets.slice(0, 5)
  const totalCost = history?.total_final_cost

  useEffect(() => {
    if (!room) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [room, onClose])

  if (!room) return null

  const badge = AVAILABILITY_BADGE[room.availability] || AVAILABILITY_BADGE.libre
  const isMaintenance = room.availability === 'maintenance'
  const isOccupied = room.availability === 'occupe'

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[var(--color-text-primary)]/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-drawer-title"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-[var(--color-border)] bg-[var(--color-bg-surface)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 py-3.5">
          <div className="min-w-0 text-left">
            <div className="flex items-center gap-2">
              <h2
                id="room-drawer-title"
                className="text-sm font-semibold text-[var(--color-text-primary)]"
              >
                {room.code}
              </h2>
              <StatusBadge label={badge.label} tone={badge.tone} />
            </div>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              {room.building} • {room.floor} • {room.type_label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau de la salle"
            className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Corps */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 text-left">
          {/* Capacité */}
          <dl className="grid grid-cols-2 divide-x divide-[var(--color-border)] rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-xs">
            <div className="p-3">
              <dt className="text-[11px] text-[var(--color-text-muted)]">
                Capacité nominale
              </dt>
              <dd className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                {room.capacity_nominal} places
              </dd>
            </div>
            <div className="p-3">
              <dt className="text-[11px] text-[var(--color-text-muted)]">
                Capacité maximale
              </dt>
              <dd className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                {room.capacity_max} places
              </dd>
            </div>
          </dl>

          {/* Équipements */}
          <section>
            <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
              Équipements disponibles
            </h3>
            {room.equipment_labels.length === 0 ? (
              <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
                Aucun équipement spécifique renseigné.
              </p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {room.equipment_labels.map((label) => (
                  <li
                    key={label}
                    className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
                  >
                    {label}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Réservations / créneaux occupés */}
          <section>
            <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
              {isStudent
                ? `Créneaux occupés à venir (${bookings.length})`
                : `Réservations à venir (${bookings.length})`}
            </h3>
            {loadingBookings ? (
              <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
                Chargement...
              </p>
            ) : bookings.length === 0 ? (
              <p className="mt-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2.5 text-xs text-[var(--color-text-secondary)]">
                {isStudent
                  ? 'Aucun créneau occupé prévu sur cette salle.'
                  : 'Aucune réservation prévue sur cette salle.'}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-[var(--color-border)] rounded border border-[var(--color-border)]">
                {bookings.map((bk) => {
                  const st =
                    BOOKING_STATUS_BADGE[bk.status] ||
                    BOOKING_STATUS_BADGE.en_attente
                  return (
                    <li key={bk.id} className="px-3 py-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium tabular-nums text-[var(--color-text-primary)]">
                          {formatSlot(bk.start_at, bk.end_at)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {!isStudent && <PriorityBadge usage={bk.usage} />}
                          <StatusBadge
                            label={isStudent ? 'Occupée' : st.label}
                            tone={isStudent ? 'danger' : st.tone}
                          />
                        </div>
                      </div>
                      {!isStudent && (
                        <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                          {bk.purpose || 'Occupation planifiée'}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {/* Historique des interventions (MA-05) */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
                {`Historique des interventions (${history?.count ?? historyTickets.length})`}
              </h3>
              {typeof totalCost === 'number' && (
                <span className="text-[11px] font-medium tabular-nums text-[var(--color-text-secondary)]">
                  Coût cumulé : {Number(totalCost).toLocaleString('fr-FR')} DA
                </span>
              )}
            </div>
            {loadingHistory ? (
              <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
                Chargement...
              </p>
            ) : historyTickets.length === 0 ? (
              <p className="mt-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2.5 text-xs text-[var(--color-text-secondary)]">
                Aucune intervention enregistrée sur cette salle.
              </p>
            ) : (
              <>
                <ul className="mt-2 divide-y divide-[var(--color-border)] rounded border border-[var(--color-border)]">
                  {visibleHistory.map((tk) => {
                    const st =
                      MAINTENANCE_STATUS_BADGE[tk.status] || {
                        label: tk.status || '—',
                        tone: 'neutral',
                      }
                    return (
                      <li key={tk.ticket_id} className="px-3 py-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium tabular-nums text-[var(--color-text-primary)]">
                            {tk.ticket_number}
                          </span>
                          <StatusBadge label={st.label} tone={st.tone} />
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                          {tk.category_name_fr || 'Intervention'} ·{' '}
                          {formatHistoryDay(tk.created_at)}
                          {tk.provider ? ` · ${tk.provider}` : ''}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--color-text-muted)]">
                          {tk.description}
                        </p>
                        {tk.final_cost != null && (
                          <p className="mt-0.5 text-[11px] font-medium tabular-nums text-[var(--color-text-primary)]">
                            Coût final :{' '}
                            {Number(tk.final_cost).toLocaleString('fr-FR')} DA
                          </p>
                        )}
                      </li>
                    )
                  })}
                </ul>
                {historyTickets.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllHistory((value) => !value)}
                    className="mt-2 text-[11px] font-medium text-[var(--color-primary)] underline"
                  >
                    {showAllHistory
                      ? 'Afficher moins'
                      : `Afficher les ${historyTickets.length} interventions`}
                  </button>
                )}
              </>
            )}
          </section>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 py-3">
          <Link
            to={`/signaler-panne?room=${encodeURIComponent(room.room_id)}`}
            className="text-xs font-medium text-[var(--color-primary)] underline"
          >
            Signaler une panne
          </Link>

          {!isMaintenance && (
            <Button
              variant={isOccupied ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => onBook(room)}
            >
              {isOccupied ? 'Demander ce créneau' : 'Réserver'}
            </Button>
          )}
        </div>
      </aside>
    </div>
  )
}
