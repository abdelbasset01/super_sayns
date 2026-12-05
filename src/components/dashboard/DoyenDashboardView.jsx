import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { getDoyenDashboard } from '../../lib/api'
import { ROLE_LABELS } from '../../lib/roleRoutes'
import Button from '../ui/Button'
import DoyenArbitrationsPanel from './DoyenArbitrationsPanel'
import DoyenKpiCards from './DoyenKpiCards'
import DoyenMaintenancePanel from './DoyenMaintenancePanel'
import DoyenOccupancyChart from './DoyenOccupancyChart'
import DoyenSkeleton from './DoyenSkeleton'
import {
  DoyenHoursDonutCard,
  DoyenRoomsByDepartmentCard,
} from './DoyenSecondaryCharts'
import '../../styles/dashboard.css'

function ErrorState({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] p-6 text-start"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-status-danger-text)]"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-semibold text-[var(--color-status-danger-text)]">
            Impossible de charger le tableau de bord
          </p>
          <p className="mt-1 text-[13px] text-[var(--color-status-danger-text)]">
            {message}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={onRetry}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Réessayer
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function DoyenDashboardView({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    getDoyenDashboard()
      .then((res) => {
        if (!active) return
        setData(res)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || 'Impossible de charger le tableau de bord.')
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadToken])

  if (loading && !data) return <DoyenSkeleton />
  if (error) {
    return (
      <ErrorState
        message={error}
        onRetry={() => setReloadToken((token) => token + 1)}
      />
    )
  }
  if (!data) return <DoyenSkeleton />

  const occupancy = data.occupancy || []
  const arbitrages = data.arbitrages || []
  const maintenanceRooms = data.maintenance_rooms || []

  const faculty = user?.faculty_name || user?.department
  const roleLabel = ROLE_LABELS[user?.role] || user?.role
  const subtitle = `Session active : ${user?.full_name || '—'}${
    faculty ? ` — ${faculty}` : ` — ${roleLabel}`
  }`

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-[var(--color-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Tableau de bord — Doyen de la faculté
          </h1>
          <p className="mt-1 text-[13px] text-[var(--color-text-secondary)]">
            {subtitle}
          </p>
        </div>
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
      </header>

      <DoyenKpiCards
        occupancy={occupancy}
        arbitrages={arbitrages}
        maintenance={maintenanceRooms}
        weekStart={data.week_start}
      />

      <DoyenOccupancyChart occupancy={occupancy} weekStart={data.week_start} />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <DoyenHoursDonutCard occupancy={occupancy} />
        </div>
        <div className="lg:col-span-6">
          <DoyenRoomsByDepartmentCard occupancy={occupancy} />
        </div>
      </div>

      <DoyenArbitrationsPanel arbitrages={arbitrages} />

      <DoyenMaintenancePanel rooms={maintenanceRooms} />
    </div>
  )
}
