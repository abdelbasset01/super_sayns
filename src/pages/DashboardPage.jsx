import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import PageHeader from '../components/ui/PageHeader'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { getDashboardDataForRole, ROLE_LABELS } from '../lib/api'

const ROOM_STATUS_TONE = {
  available: { label: 'Disponible', tone: 'success' },
  occupied: { label: 'Occupée', tone: 'warning' },
  maintenance: { label: 'En maintenance', tone: 'danger' },
}

export default function DashboardPage() {
  const { user } = useAuth()
  const [data, setData] = useState(null)

  useEffect(() => {
    let active = true
    if (user?.role) {
      getDashboardDataForRole(user.role).then((res) => {
        if (active) setData(res)
      })
    }
    return () => {
      active = false
    }
  }, [user?.role])

  if (!data) {
    return (
      <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-xs text-[var(--color-text-secondary)]">
        Chargement du tableau de bord...
      </div>
    )
  }

  const pageTitle =
    user.role === 'rectorat' ? 'Vue globale des espaces' : 'Tableau de bord'

  const primaryActionByRole = {
    etudiant: { to: '/rechercher-salle', label: 'Rechercher une salle' },
    enseignant: { to: '/calendrier', label: 'Ouvrir le calendrier' },
    chef_departement: {
      to: '/affectation-cours',
      label: 'Affectation des cours',
    },
    ats: { to: '/maintenance', label: 'Suivi maintenance' },
    rectorat: { to: '/regles-priorite', label: 'Règles de priorité' },
  }

  const primaryAction = primaryActionByRole[user.role]

  const summaryRows = [
    { label: 'Total des salles', value: data.summaryCounts.totalRooms },
    { label: 'Salles disponibles', value: data.summaryCounts.availableRooms },
    { label: 'Salles occupées', value: data.summaryCounts.occupiedRooms },
    { label: 'En maintenance', value: data.summaryCounts.maintenanceRooms },
    {
      label: 'Réservations du jour',
      value: data.summaryCounts.todayBookingsCount,
    },
    {
      label: 'Demandes en attente',
      value: data.summaryCounts.pendingRequestsCount,
    },
  ]

  const bookingColumns = [
    {
      key: 'time',
      label: 'Horaire',
      render: (b) => (
        <span className="font-medium whitespace-nowrap">
          {b.startTime}–{b.endTime}
        </span>
      ),
    },
    {
      key: 'roomCode',
      label: 'Salle',
      render: (b) => <span className="font-semibold">{b.roomCode}</span>,
    },
    {
      key: 'purpose',
      label: 'Objet',
      render: (b) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {b.purpose}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {b.requester} ({b.headcount} pers.)
          </p>
        </div>
      ),
    },
    {
      key: 'usageType',
      label: 'Usage',
      render: (b) => <span>{b.usageType}</span>,
    },
    {
      key: 'status',
      label: 'Statut',
      render: (b) => (
        <StatusBadge
          label={b.status}
          tone={b.status === 'Confirmée' ? 'success' : 'warning'}
        />
      ),
    },
  ]

  const roomColumns = [
    {
      key: 'code',
      label: 'Code',
      render: (r) => <span className="font-semibold">{r.code}</span>,
    },
    {
      key: 'name',
      label: 'Désignation',
      render: (r) => r.name,
    },
    {
      key: 'building',
      label: 'Bâtiment',
      render: (r) => `${r.building} (${r.floor})`,
    },
    {
      key: 'nominalCapacity',
      label: 'Capacité',
      render: (r) => `${r.nominalCapacity} places`,
    },
    {
      key: 'status',
      label: 'Statut',
      render: (r) => {
        const meta = ROOM_STATUS_TONE[r.status] || {
          label: r.status,
          tone: 'neutral',
        }
        return <StatusBadge label={meta.label} tone={meta.tone} />
      },
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title={pageTitle}
        subtitle={`Session active : ${user.full_name} — ${ROLE_LABELS[user.role]} (${user.department})`}
        actions={
          <>
            {primaryAction && (
              <Link to={primaryAction.to}>
                <Button variant="primary" size="sm">
                  {primaryAction.label}
                </Button>
              </Link>
            )}
            {user.role !== 'ats' && (
              <Button
                variant="secondary"
                size="sm"
                disabled
                title="Bientôt disponible"
              >
                Exporter (Bientôt disponible)
              </Button>
            )}
          </>
        }
      />

      {/* Synthèse chiffrée sobre (ligne unique avec séparateurs 1px, sans tuiles colorées) */}
      <section aria-label="Indicateurs des locaux">
        <div className="grid grid-cols-2 divide-x divide-y divide-[var(--color-border)] rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
          {summaryRows.map((item) => (
            <div key={item.label} className="px-3.5 py-3 text-left">
              <p className="text-[11px] text-[var(--color-text-secondary)]">
                {item.label}
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--color-text-primary)]">
                {item.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Tableau principal adapté : réservations du jour */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Occupations planifiées aujourd’hui
          </h2>
          <Link
            to="/notifications"
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            Voir les notifications
          </Link>
        </div>
        <DataTable
          columns={bookingColumns}
          rows={data.todayBookings}
          minWidthClass="min-w-[600px]"
        />
      </section>

      {/* Inventaire synthétique des locaux */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          État courant des salles ({data.rooms.length} locaux)
        </h2>
        <DataTable
          columns={roomColumns}
          rows={data.rooms}
          minWidthClass="min-w-[640px]"
          maxHeightClass="max-h-[340px]"
        />
      </section>
    </div>
  )
}
