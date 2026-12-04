import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import PageHeader from '../components/ui/PageHeader'
import PriorityBadge from '../components/ui/PriorityBadge'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { cancelBooking, getMyBookings, supabase } from '../lib/api'

const STATUS_BADGE_MAP = {
  en_attente: { label: 'En attente', tone: 'warning' },
  confirmee: { label: 'Confirmée', tone: 'success' },
  refusee: { label: 'Refusée', tone: 'danger' },
  annulee: { label: 'Annulée', tone: 'neutral' },
  arbitrage: { label: 'Arbitrage', tone: 'warning' },
  deplacee: { label: 'Déplacée', tone: 'danger' },
}

const TABS = [
  { id: 'upcoming', label: 'À venir' },
  { id: 'history', label: 'Historique' },
  { id: 'all', label: 'Toutes' },
]

function isHistoryBooking(bk, nowMs) {
  if (
    bk.status === 'annulee' ||
    bk.status === 'refusee' ||
    bk.status === 'deplacee'
  ) {
    return true
  }
  const endMs = bk.end_at ? new Date(bk.end_at).getTime() : 0
  return endMs < nowMs
}

function isUpcomingBooking(bk, nowMs) {
  if (
    bk.status !== 'en_attente' &&
    bk.status !== 'arbitrage' &&
    bk.status !== 'confirmee'
  ) {
    return false
  }
  const endMs = bk.end_at ? new Date(bk.end_at).getTime() : 0
  return endMs >= nowMs
}

function formatDateRange(startIso, endIso) {
  const s = new Date(startIso)
  const e = new Date(endIso)
  const datePart = s.toLocaleDateString('fr-FR', {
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
  return { datePart, timePart: `${startPart}–${endPart}` }
}

export default function MyBookingsPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [cancellingId, setCancellingId] = useState(null)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('upcoming')
  const [highlightedId, setHighlightedId] = useState(null)

  const loadBookings = useCallback(async () => {
    if (!user) return
    try {
      const rows = await getMyBookings(user)
      setBookings(rows)
    } catch (err) {
      setError(err.message || 'Impossible de charger vos réservations.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    setLoading(true)
    loadBookings()
  }, [loadBookings])

  // Surlignage pendant 5 secondes d'une nouvelle réservation (?highlight=ID)
  useEffect(() => {
    const rawId = searchParams.get('highlight')
    if (!rawId) return
    const parsedId = Number(rawId)
    if (!Number.isFinite(parsedId) || parsedId <= 0) return

    setActiveTab('upcoming')
    setHighlightedId(parsedId)

    const timer = setTimeout(() => {
      setHighlightedId(null)
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.delete('highlight')
          return next
        },
        { replace: true },
      )
    }, 5000)

    return () => clearTimeout(timer)
  }, [searchParams, setSearchParams])

  // Abonnement temps réel sur les réservations de l'utilisateur
  useEffect(() => {
    if (!supabase || !user?.id) return undefined

    const channel = supabase
      .channel(`my-bookings-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bookings',
          filter: `requester_id=eq.${user.id}`,
        },
        () => {
          loadBookings()
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user?.id, loadBookings])

  const counts = useMemo(() => {
    const nowMs = Date.now()
    return {
      upcoming: bookings.filter((b) => isUpcomingBooking(b, nowMs)).length,
      history: bookings.filter((b) => isHistoryBooking(b, nowMs)).length,
      all: bookings.length,
    }
  }, [bookings])

  const filteredBookings = useMemo(() => {
    const nowMs = Date.now()
    if (activeTab === 'upcoming') {
      return bookings.filter((b) => isUpcomingBooking(b, nowMs))
    }
    if (activeTab === 'history') {
      return bookings.filter((b) => isHistoryBooking(b, nowMs))
    }
    return bookings
  }, [bookings, activeTab])

  const handleCancel = async (bookingId) => {
    setError('')
    setCancellingId(bookingId)
    try {
      await cancelBooking(bookingId, 'Annulée par le demandeur')
      await loadBookings()
    } catch (err) {
      setError(err.message || 'Impossible d’annuler cette réservation.')
    } finally {
      setCancellingId(null)
    }
  }

  const columns = [
    {
      key: 'id',
      label: 'Référence',
      render: (bk) => (
        <span className="font-semibold text-[var(--color-primary)]">
          #{bk.id}
        </span>
      ),
    },
    {
      key: 'room',
      label: 'Salle',
      render: (bk) => (
        <span className="font-medium text-[var(--color-text-primary)]">
          {bk.room_label || bk.room_code || bk.room_id}
        </span>
      ),
    },
    {
      key: 'slot',
      label: 'Date et créneau',
      render: (bk) => {
        const { datePart, timePart } = formatDateRange(bk.start_at, bk.end_at)
        return (
          <div className="whitespace-nowrap tabular-nums">
            <p className="font-medium text-[var(--color-text-primary)]">
              {datePart}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {timePart}
            </p>
          </div>
        )
      },
    },
    {
      key: 'purpose',
      label: 'Objet',
      render: (bk) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {bk.purpose}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {bk.headcount} pers.
          </p>
        </div>
      ),
    },
    {
      key: 'usage',
      label: 'Priorité',
      render: (bk) => <PriorityBadge usage={bk.usage} />,
    },
    {
      key: 'status',
      label: 'Statut',
      render: (bk) => {
        const meta = STATUS_BADGE_MAP[bk.status] || STATUS_BADGE_MAP.en_attente
        return (
          <div className="space-y-0.5">
            <StatusBadge label={meta.label} tone={meta.tone} />
            {bk.decision_reason && (
              <p className="max-w-[200px] truncate text-[11px] text-[var(--color-text-secondary)]" title={bk.decision_reason}>
                {bk.decision_reason}
              </p>
            )}
          </div>
        )
      },
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (bk) => {
        const canCancel =
          bk.status === 'en_attente' || bk.status === 'confirmee'
        if (!canCancel) {
          return (
            <span className="text-[11px] text-[var(--color-text-muted)]">
              —
            </span>
          )
        }
        return (
          <Button
            variant="danger"
            size="sm"
            disabled={cancellingId === bk.id}
            onClick={() => handleCancel(bk.id)}
          >
            {cancellingId === bk.id ? 'Annulation...' : 'Annuler'}
          </Button>
        )
      },
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Mes réservations"
        subtitle="Suivez l’état de vos demandes et annulez une réservation si nécessaire."
        actions={
          <Link to="/rechercher-salle">
            <Button variant="primary" size="sm">
              Rechercher une salle
            </Button>
          </Link>
        }
      />

      {/* Onglets de filtre */}
      <div
        role="tablist"
        aria-label="Filtrer mes réservations"
        className="flex flex-wrap gap-1.5 border-b border-[var(--color-border)] pb-2"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                  : 'border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {tab.label} ({counts[tab.id]})
            </button>
          )
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2 text-left text-xs text-[var(--color-status-danger-text)]"
        >
          {error}
        </div>
      )}

      <DataTable
        columns={columns}
        rows={filteredBookings}
        loading={loading}
        minWidthClass="min-w-[680px]"
        rowClassName={(bk) =>
          highlightedId && Number(bk.id) === Number(highlightedId)
            ? 'bg-[var(--color-primary-soft)] transition-colors duration-300'
            : ''
        }
        emptyTitle="Aucune réservation dans cet onglet"
        emptyDescription={
          activeTab === 'upcoming'
            ? 'Aucune réservation à venir. Utilisez « Rechercher une salle » pour effectuer une demande.'
            : 'Aucune réservation trouvée pour ce filtre.'
        }
      />
    </div>
  )
}
