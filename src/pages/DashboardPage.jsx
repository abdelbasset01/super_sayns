import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import DonutChart from '../components/ui/DonutChart'
import PageHeader from '../components/ui/PageHeader'
import PriorityBadge from '../components/ui/PriorityBadge'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import {
  getDashboardDataForRole,
  getDoyenDashboard,
  ROLE_LABELS,
} from '../lib/api'

const ROOM_STATUS_TONE = {
  available: { label: 'Disponible', tone: 'success' },
  occupied: { label: 'Occupée', tone: 'warning' },
  maintenance: { label: 'En maintenance', tone: 'danger' },
}

function formatShortSlot(startIso, endIso) {
  if (!startIso || !endIso) return '—'
  const s = new Date(startIso)
  const e = new Date(endIso)
  const d = s.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
  const t1 = s.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const t2 = e.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return `${d} • ${t1}–${t2}`
}

export default function DashboardPage() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [doyenData, setDoyenData] = useState(null)
  const [doyenError, setDoyenError] = useState('')

  useEffect(() => {
    let active = true
    if (user?.role === 'faculte') {
      setDoyenError('')
      getDoyenDashboard()
        .then((res) => {
          if (active) setDoyenData(res)
        })
        .catch((err) => {
          if (active) setDoyenError(err.message || 'Impossible de charger le tableau de bord.')
        })
    } else if (user?.role) {
      getDashboardDataForRole(user.role).then((res) => {
        if (active) setData(res)
      })
    }
    return () => {
      active = false
    }
  }, [user?.role])

  if (user?.role === 'faculte') {
    if (doyenError) {
      return (
        <div
          role="alert"
          className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] p-4 text-xs text-[var(--color-status-danger-text)]"
        >
          {doyenError}
        </div>
      )
    }

    if (!doyenData) {
      return (
        <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-xs text-[var(--color-text-secondary)]">
          Chargement du tableau de bord de la faculté...
        </div>
      )
    }

    const occupancyColumns = [
      {
        key: 'entity_name',
        label: 'Département / Entité',
        render: (row) => (
          <span className="font-semibold text-[var(--color-text-primary)]">
            {row.entity_kind === 'faculte' ? 'Faculté – usage commun' : row.entity_name}
          </span>
        ),
      },
      {
        key: 'room_count',
        label: 'Salles',
        render: (row) => <span className="tabular-nums">{row.room_count}</span>,
      },
      {
        key: 'booked_hours',
        label: 'Heures confirmées (semaine)',
        render: (row) => <span className="tabular-nums">{row.booked_hours} h</span>,
      },
      {
        key: 'capacity_hours',
        label: 'Capacité hebdo (60 h/salle)',
        render: (row) => <span className="tabular-nums">{row.capacity_hours} h</span>,
      },
      {
        key: 'occupancy_pct',
        label: 'Taux d’occupation',
        render: (row) => (
          <span className="font-semibold tabular-nums text-[var(--color-primary)]">
            {row.occupancy_pct} %
          </span>
        ),
      },
    ]

    const arbColumns = [
      {
        key: 'booking_id',
        label: 'Dossier',
        render: (row) => (
          <span className="font-semibold text-[var(--color-primary)]">
            #{row.booking_id}
          </span>
        ),
      },
      {
        key: 'room_code',
        label: 'Salle',
        render: (row) => `${row.room_code} (${row.building_name})`,
      },
      {
        key: 'slot',
        label: 'Créneau',
        render: (row) => (
          <span className="tabular-nums">{formatShortSlot(row.start_at, row.end_at)}</span>
        ),
      },
      {
        key: 'incoming',
        label: 'Demande prioritaire',
        render: (row) => (
          <div className="space-y-0.5">
            <PriorityBadge usage={row.usage} />
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {row.requester_name} ({row.requester_entity_name || '—'})
            </p>
          </div>
        ),
      },
      {
        key: 'displaced',
        label: 'Réservation concernée',
        render: (row) => (
          <div className="space-y-0.5">
            {row.displaced_usage && <PriorityBadge usage={row.displaced_usage} />}
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {row.displaced_owner_name || '—'} ({row.displaced_entity_name || '—'})
            </p>
          </div>
        ),
      },
      {
        key: 'link',
        label: 'Action',
        align: 'right',
        render: () => (
          <Link
            to="/arbitrages"
            className="font-medium text-[var(--color-primary)] underline"
          >
            Arbitrer
          </Link>
        ),
      },
    ]

    const maintenanceColumns = [
      {
        key: 'code',
        label: 'Code',
        render: (row) => (
          <span className="font-semibold text-[var(--color-primary)]">{row.code}</span>
        ),
      },
      {
        key: 'building_name',
        label: 'Bâtiment & Niveau',
        render: (row) =>
          `${row.building_name} (${row.level === 0 ? 'RDC' : `Niveau ${row.level}`})`,
      },
      {
        key: 'entity_name',
        label: 'Propriétaire',
        render: (row) => row.entity_name,
      },
      {
        key: 'status',
        label: 'Statut',
        render: () => <StatusBadge label="En maintenance" tone="neutral" />,
      },
    ]

    return (
      <div className="space-y-5">
        <PageHeader
          title="Tableau de bord — Doyen de la faculté"
          subtitle={`Session active : ${user.full_name} — ${ROLE_LABELS[user.role]} (${user.department})`}
          actions={
            <div className="flex flex-wrap gap-2">
              <Link to="/repartition-salles">
                <Button variant="primary" size="sm">
                  Répartition des salles
                </Button>
              </Link>
              <Link to="/arbitrages">
                <Button variant="secondary" size="sm">
                  Voir les arbitrages
                </Button>
              </Link>
            </div>
          }
        />

        <section className="space-y-2 text-left">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Occupation hebdomadaire par département (Dimanche–Jeudi, 08:00–20:00)
          </h2>
          <DataTable
            columns={occupancyColumns}
            rows={doyenData.occupancy || []}
            keyField="entity_id"
            minWidthClass="min-w-[640px]"
            emptyTitle="Aucune donnée d’occupation"
          />
        </section>

        <section className="space-y-2 text-left">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Arbitrages inter-départements en cours ({(doyenData.arbitrages || []).length})
            </h2>
            <Link
              to="/arbitrages"
              className="text-xs font-medium text-[var(--color-primary)] underline"
            >
              Ouvrir la page Arbitrages
            </Link>
          </div>
          <DataTable
            columns={arbColumns}
            rows={doyenData.arbitrages || []}
            keyField="booking_id"
            minWidthClass="min-w-[680px]"
            emptyTitle="Aucun arbitrage inter-départements en cours"
            emptyDescription="Tous les arbitrages inter-départements ont été traités."
          />
        </section>

        <section className="space-y-2 text-left">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Salles actuellement en maintenance ({(doyenData.maintenance_rooms || []).length})
          </h2>
          <DataTable
            columns={maintenanceColumns}
            rows={doyenData.maintenance_rooms || []}
            keyField="id"
            minWidthClass="min-w-[560px]"
            emptyTitle="Aucune salle en maintenance"
            emptyDescription="Toutes les salles de la faculté sont opérationnelles."
          />
        </section>
      </div>
    )
  }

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

      {/* Statistiques des salles (graphique) */}
      <section aria-label="Statistiques des salles" className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-left">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">Statistiques des salles</h2>
          <p className="text-[11px] text-[var(--color-text-secondary)]">Répartition en temps réel</p>
        </div>
        <DonutChart
          centerLabel="Salles"
          centerValue={data.summaryCounts.totalRooms}
          segments={[
            { label: 'Salles libres', value: data.summaryCounts.availableRooms, color: '#16a34a' },
            { label: 'Salles occupées', value: data.summaryCounts.occupiedRooms, color: '#dc2626' },
            { label: 'En maintenance', value: data.summaryCounts.maintenanceRooms, color: '#f59e0b' },
          ]}
        />
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[var(--color-border)] pt-3 sm:grid-cols-3 lg:grid-cols-6">
          {summaryRows.map((item) => (
            <div key={item.label} className="text-left">
              <p className="text-[11px] text-[var(--color-text-secondary)]">{item.label}</p>
              <p className="mt-0.5 text-base font-semibold tabular-nums text-[var(--color-text-primary)]">{item.value}</p>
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
