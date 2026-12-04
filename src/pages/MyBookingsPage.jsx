import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import PageHeader from '../components/ui/PageHeader'
import PriorityBadge from '../components/ui/PriorityBadge'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { cancelBooking, getMyBookings } from '../lib/api'

const STATUS_BADGE_MAP = {
  en_attente: { label: 'En attente', tone: 'warning' },
  confirmee: { label: 'Confirmée', tone: 'success' },
  refusee: { label: 'Refusée', tone: 'danger' },
  annulee: { label: 'Annulée', tone: 'neutral' },
  arbitrage: { label: 'Arbitrage', tone: 'warning' },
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
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [cancellingId, setCancellingId] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getMyBookings(user)
      .then((rows) => {
        if (active) setBookings(rows)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user])

  const handleCancel = async (bookingId) => {
    setError('')
    setCancellingId(bookingId)
    try {
      await cancelBooking(bookingId, 'Annulée par le demandeur')
      const updated = await getMyBookings(user)
      setBookings(updated)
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
        return <StatusBadge label={meta.label} tone={meta.tone} />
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
        rows={bookings}
        loading={loading}
        minWidthClass="min-w-[680px]"
        emptyTitle="Aucune réservation enregistrée"
        emptyDescription="Utilisez « Rechercher une salle » pour effectuer une demande."
      />
    </div>
  )
}
