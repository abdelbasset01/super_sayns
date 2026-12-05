import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  HorizontalBarChart,
  PeakHoursLineChart,
  StackedWeeklyBarChart,
  VerticalBarChart,
} from '../components/dashboard/RoleCharts'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import DonutChart from '../components/ui/DonutChart'
import PageHeader from '../components/ui/PageHeader'
import PriorityBadge from '../components/ui/PriorityBadge'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import {
  getDepartmentDashboard,
  getDoyenDashboard,
  getRectoratDashboard,
  getStudentDashboard,
  getTeacherDashboard,
} from '../lib/api'
import { getRoleHomePath, ROLE_LABELS } from '../lib/roleRoutes'
import { urgencyLabel, urgencyTone } from '../lib/ticketPriority'

const BOOKING_STATUS_META = {
  confirmee: { label: 'Confirmée', tone: 'success' },
  en_attente: { label: 'En attente', tone: 'warning' },
  arbitrage: { label: 'Arbitrage', tone: 'warning' },
  refusee: { label: 'Refusée', tone: 'danger' },
  annulee: { label: 'Annulée', tone: 'neutral' },
  deplacee: { label: 'Déplacée', tone: 'danger' },
}

const TICKET_STATUS_META = {
  signale: { label: 'Signalé', tone: 'warning' },
  planifie: { label: 'Planifié', tone: 'info' },
  en_cours: { label: 'En cours', tone: 'warning' },
  resolu: { label: 'Résolu', tone: 'success' },
  clos: { label: 'Clôturé', tone: 'success' },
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

function ErrorBox({ message }) {
  return (
    <div
      role="alert"
      className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] p-4 text-left text-xs text-[var(--color-status-danger-text)]"
    >
      {message}
    </div>
  )
}

function LoadingBox({ label = 'Chargement du tableau de bord...' }) {
  return (
    <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-left text-xs text-[var(--color-text-secondary)]">
      {label}
    </div>
  )
}

function StudentDashboardView({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getStudentDashboard()
      .then((res) => {
        if (active) setData(res)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Impossible de charger le tableau de bord.')
      })
    return () => {
      active = false
    }
  }, [])

  if (error) return <ErrorBox message={error} />
  if (!data) return <LoadingBox />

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

  const bookingCols = [
    {
      key: 'room_code',
      label: 'Salle',
      render: (b) => (
        <div>
          <span className="font-semibold text-[var(--color-primary)]">
            {b.room_code}
          </span>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {b.building_name}
          </p>
        </div>
      ),
    },
    {
      key: 'slot',
      label: 'Créneau',
      render: (b) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatShortSlot(b.start_at, b.end_at)}
        </span>
      ),
    },
    {
      key: 'purpose',
      label: 'Objet',
      render: (b) => b.purpose || 'Usage libre',
    },
    {
      key: 'status',
      label: 'Statut',
      render: (b) => {
        const meta = BOOKING_STATUS_META[b.status] || BOOKING_STATUS_META.en_attente
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge label={meta.label} tone={meta.tone} />
            {b.flagged && <StatusBadge label="Alerte maintenance" tone="warning" />}
          </div>
        )
      },
    },
  ]

  const ticketCols = [
    {
      key: 'ticket_number',
      label: 'Ticket',
      render: (t) => (
        <span className="font-semibold tabular-nums text-[var(--color-primary)]">
          {t.ticket_number}
        </span>
      ),
    },
    {
      key: 'room_code',
      label: 'Salle',
      render: (t) => `${t.room_code} (${t.building_name})`,
    },
    {
      key: 'category_name_fr',
      label: 'Catégorie',
      render: (t) => t.category_name_fr || '—',
    },
    {
      key: 'urgency',
      label: 'Urgence',
      render: (t) => (
        <StatusBadge
          label={urgencyLabel(t.urgency)}
          tone={urgencyTone(t.urgency)}
        />
      ),
    },
    {
      key: 'status',
      label: 'Statut',
      render: (t) => {
        const meta = TICKET_STATUS_META[t.status] || TICKET_STATUS_META.signale
        return <StatusBadge label={meta.label} tone={meta.tone} />
      },
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tableau de bord"
        subtitle={`Session active : ${user.full_name} — ${ROLE_LABELS[user.role]}`}
        actions={
          <Link to="/rechercher-salle">
            <Button variant="primary" size="sm">
              Rechercher une salle
            </Button>
          </Link>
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

      <section className="space-y-2 text-left">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Mes 3 prochaines réservations
          </h2>
          <Link
            to="/mes-reservations"
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            Voir toutes mes réservations
          </Link>
        </div>
        <DataTable
          columns={bookingCols}
          rows={data.next_bookings || []}
          minWidthClass="min-w-[540px]"
          emptyTitle="Aucune réservation à venir"
          emptyDescription="Recherchez une salle pour effectuer une nouvelle demande."
        />
      </section>

      <section className="space-y-2 text-left">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Mes signalements ouverts ({(data.open_tickets || []).length})
          </h2>
          <Link
            to="/signaler-panne"
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            Signaler une panne
          </Link>
        </div>
        <DataTable
          columns={ticketCols}
          rows={data.open_tickets || []}
          minWidthClass="min-w-[560px]"
          emptyTitle="Aucun signalement ouvert"
          emptyDescription="Vous n’avez aucune panne en cours de traitement."
        />
      </section>
    </div>
  )
}

function TeacherDashboardView({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getTeacherDashboard()
      .then((res) => {
        if (active) setData(res)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Impossible de charger le tableau de bord.')
      })
    return () => {
      active = false
    }
  }, [])

  if (error) return <ErrorBox message={error} />
  if (!data) return <LoadingBox />

  const bookingCols = [
    {
      key: 'room_code',
      label: 'Salle',
      render: (b) => (
        <div>
          <span className="font-semibold text-[var(--color-primary)]">
            {b.room_code}
          </span>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {b.building_name}
          </p>
        </div>
      ),
    },
    {
      key: 'slot',
      label: 'Date & créneau',
      render: (b) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatShortSlot(b.start_at, b.end_at)}
        </span>
      ),
    },
    {
      key: 'purpose',
      label: 'Objet',
      render: (b) => b.purpose || '—',
    },
    {
      key: 'usage',
      label: 'Type d’usage',
      render: (b) => <PriorityBadge usage={b.usage} />,
    },
    {
      key: 'status',
      label: 'Statut',
      render: (b) => {
        const meta = BOOKING_STATUS_META[b.status] || BOOKING_STATUS_META.en_attente
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge label={meta.label} tone={meta.tone} />
            {b.flagged && <StatusBadge label="Alerte maintenance" tone="warning" />}
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tableau de bord"
        subtitle={`Session active : ${user.full_name} — ${ROLE_LABELS[user.role]} (${user.department})`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/rechercher-salle">
              <Button variant="primary" size="sm">
                Rechercher une salle
              </Button>
            </Link>
            <Link to="/calendrier">
              <Button variant="secondary" size="sm">
                Calendrier
              </Button>
            </Link>
          </div>
        }
      />

      <StackedWeeklyBarChart
        title="Mes heures réservées par semaine"
        subtitle="Répartition par type d’usage sur les 4 dernières semaines et les 2 prochaines semaines"
        data={data.weekly_hours || []}
        emptyMessage="Aucune heure réservée sur cette période de 6 semaines."
      />

      <section className="space-y-2 text-left">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Réservations du jour et à venir ({(data.upcoming_bookings || []).length})
          </h2>
          <Link
            to="/mes-reservations"
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            Mes réservations
          </Link>
        </div>
        <DataTable
          columns={bookingCols}
          rows={data.upcoming_bookings || []}
          minWidthClass="min-w-[600px]"
          emptyTitle="Aucune réservation planifiée"
        />
      </section>

      <section className="space-y-2 text-left">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Mes demandes en attente ({(data.pending_requests || []).length})
        </h2>
        <DataTable
          columns={bookingCols}
          rows={data.pending_requests || []}
          minWidthClass="min-w-[600px]"
          emptyTitle="Aucune demande en attente"
          emptyDescription="Toutes vos demandes ont été traitées."
        />
      </section>
    </div>
  )
}

function DepartmentHeadDashboardView({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getDepartmentDashboard()
      .then((res) => {
        if (active) setData(res)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Impossible de charger le tableau de bord.')
      })
    return () => {
      active = false
    }
  }, [])

  if (error) return <ErrorBox message={error} />
  if (!data) return <LoadingBox />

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
        <span className="tabular-nums">
          {formatShortSlot(row.start_at, row.end_at)}
        </span>
      ),
    },
    {
      key: 'incoming',
      label: 'Demande prioritaire',
      render: (row) => (
        <div className="space-y-0.5">
          <PriorityBadge usage={row.usage} />
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {row.requester_name}
          </p>
        </div>
      ),
    },
    {
      key: 'action',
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
      label: 'Salle',
      render: (row) => (
        <span className="font-semibold text-[var(--color-primary)]">
          {row.code}
        </span>
      ),
    },
    {
      key: 'building_name',
      label: 'Bâtiment & Niveau',
      render: (row) =>
        `${row.building_name} (${row.level === 0 ? 'RDC' : `Niveau ${row.level}`})`,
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
        title="Tableau de bord — Chef de département"
        subtitle={`Session active : ${user.full_name} — ${user.department}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/demandes-a-valider">
              <Button variant="primary" size="sm">
                Demandes à valider ({data.pending_count ?? 0})
              </Button>
            </Link>
            <Link to="/salles-departement">
              <Button variant="secondary" size="sm">
                Salles du département
              </Button>
            </Link>
          </div>
        }
      />

      {/* Indicateurs clés département */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-4 py-3 text-left">
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Demandes en attente de validation
          </p>
          <div className="mt-1 flex items-baseline justify-between">
            <p className="text-2xl font-semibold tabular-nums text-[var(--color-text-primary)]">
              {data.pending_count ?? 0}
            </p>
            <Link
              to="/demandes-a-valider"
              className="text-xs font-medium text-[var(--color-primary)] underline"
            >
              Traiter
            </Link>
          </div>
        </div>
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-4 py-3 text-left">
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Arbitrages ouverts (département)
          </p>
          <div className="mt-1 flex items-baseline justify-between">
            <p className="text-2xl font-semibold tabular-nums text-[var(--color-text-primary)]">
              {(data.arbitrages || []).length}
            </p>
            <Link
              to="/arbitrages"
              className="text-xs font-medium text-[var(--color-primary)] underline"
            >
              Ouvrir
            </Link>
          </div>
        </div>
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-4 py-3 text-left">
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Salles du département en maintenance
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--color-text-primary)]">
            {(data.maintenance_rooms || []).length}
          </p>
        </div>
      </div>

      <HorizontalBarChart
        title="Taux d'occupation des salles du département – cette semaine"
        subtitle="Heures confirmées ÷ 60 h par semaine (Dimanche–Jeudi, 08:00–20:00)"
        data={data.room_occupancy || []}
        emptyMessage="Aucune salle attribuée à votre département."
      />

      <section className="space-y-2 text-left">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Arbitrages ouverts ({(data.arbitrages || []).length})
          </h2>
          <Link
            to="/arbitrages"
            className="text-xs font-medium text-[var(--color-primary)] underline"
          >
            Voir tous les arbitrages
          </Link>
        </div>
        <DataTable
          columns={arbColumns}
          rows={data.arbitrages || []}
          keyField="booking_id"
          minWidthClass="min-w-[580px]"
          emptyTitle="Aucun arbitrage en cours"
          emptyDescription="Aucun conflit de priorité en attente pour votre département."
        />
      </section>

      <section className="space-y-2 text-left">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Salles du département en maintenance ({(data.maintenance_rooms || []).length})
        </h2>
        <DataTable
          columns={maintenanceColumns}
          rows={data.maintenance_rooms || []}
          keyField="id"
          minWidthClass="min-w-[460px]"
          emptyTitle="Aucune salle en maintenance"
          emptyDescription="Toutes les salles du département sont disponibles."
        />
      </section>
    </div>
  )
}

function DoyenDashboardView({ user }) {
  const [doyenData, setDoyenData] = useState(null)
  const [doyenError, setDoyenError] = useState('')

  useEffect(() => {
    let active = true
    getDoyenDashboard()
      .then((res) => {
        if (active) setDoyenData(res)
      })
      .catch((err) => {
        if (active) setDoyenError(err.message || 'Impossible de charger le tableau de bord.')
      })
    return () => {
      active = false
    }
  }, [])

  if (doyenError) return <ErrorBox message={doyenError} />
  if (!doyenData) return <LoadingBox label="Chargement du tableau de bord de la faculté..." />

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

function RectoratDashboardView({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getRectoratDashboard()
      .then((res) => {
        if (active) setData(res)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Impossible de charger le tableau de bord.')
      })
    return () => {
      active = false
    }
  }, [])

  if (error) return <ErrorBox message={error} />
  if (!data) return <LoadingBox />

  const maintenanceColumns = [
    {
      key: 'code',
      label: 'Salle',
      render: (row) => (
        <span className="font-semibold text-[var(--color-primary)]">
          {row.code}
        </span>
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
      label: 'Faculté / Entité',
      render: (row) => row.entity_name,
    },
    {
      key: 'status',
      label: 'Statut',
      render: () => <StatusBadge label="En maintenance" tone="neutral" />,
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
        <span className="tabular-nums">
          {formatShortSlot(row.start_at, row.end_at)}
        </span>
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
      key: 'action',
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

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tableau de bord — Rectorat"
        subtitle={`Session active : ${user.full_name} — ${ROLE_LABELS[user.role]}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/regles-priorite">
              <Button variant="primary" size="sm">
                Règles de priorité
              </Button>
            </Link>
            <Link to="/salles">
              <Button variant="secondary" size="sm">
                Salles
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <VerticalBarChart
          title="Taux d'occupation par faculté"
          subtitle="Heures confirmées ÷ (salles × 60 h/semaine, Dim–Jeu 08:00–20:00)"
          yAxisLabel="Occupation (%)"
          xAxisLabel="Facultés"
          data={data.faculty_occupancy || []}
          labelKey="faculty_name"
          valueKey="occupancy_pct"
          unit="%"
          fixedMax={100}
          formatTooltip={(item) =>
            `${item.faculty_name} : ${item.occupancy_pct} % (${item.booked_hours} h / ${item.capacity_hours} h · ${item.room_count} salles)`
          }
          emptyMessage="Aucune faculté enregistrée."
        />

        <PeakHoursLineChart
          title="Heures de pointe"
          subtitle="Réservations confirmées par heure de la journée (Dimanche–Jeudi)"
          data={data.peak_hours || []}
          emptyMessage="Aucune réservation confirmée enregistrée."
        />
      </div>

      <section className="space-y-2 text-left">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Salles en maintenance ({(data.maintenance_rooms || []).length})
        </h2>
        <DataTable
          columns={maintenanceColumns}
          rows={data.maintenance_rooms || []}
          keyField="id"
          minWidthClass="min-w-[560px]"
          emptyTitle="Aucune salle en maintenance"
          emptyDescription="Toutes les salles de l’université sont disponibles."
        />
      </section>

      <section className="space-y-2 text-left">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Arbitrages ouverts à l’échelle de l’université ({(data.arbitrages || []).length})
          </h2>
          <Link
            to="/arbitrages"
            className="text-xs font-medium text-[var(--color-primary)] underline"
          >
            Ouvrir les arbitrages
          </Link>
        </div>
        <DataTable
          columns={arbColumns}
          rows={data.arbitrages || []}
          keyField="booking_id"
          minWidthClass="min-w-[600px]"
          emptyTitle="Aucun arbitrage ouvert"
          emptyDescription="Tous les conflits de priorité ont été arbitrés."
        />
      </section>
    </div>
  )
}

export default function DashboardPage() {
  const { user } = useAuth()

  if (!user?.role) return <LoadingBox />
  // Only Faculté and Rectorat are assigned a dashboard by the specification.
  // Every other role is sent to its own landing page.
  if (user.role !== 'faculte' && user.role !== 'rectorat') {
    return <Navigate to={getRoleHomePath(user.role)} replace />
  }
  if (user.role === 'ats') return <Navigate to={getRoleHomePath('ats')} replace />
  if (user.role === 'etudiant') return <StudentDashboardView user={user} />
  if (user.role === 'enseignant') return <TeacherDashboardView user={user} />
  if (user.role === 'chef_departement') {
    return <DepartmentHeadDashboardView user={user} />
  }
  if (user.role === 'faculte') return <DoyenDashboardView user={user} />
  return <RectoratDashboardView user={user} />
}
