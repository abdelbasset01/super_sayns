import { useEffect, useMemo, useState } from 'react'
import {
  Accessibility,
  Building2,
  ChevronDown,
  Monitor,
  Projector,
  Search,
  Snowflake,
  Wifi,
} from 'lucide-react'
import Button from '../ui/Button'
import EmptyState from '../ui/EmptyState'
import RoomDetailDrawer from './RoomDetailDrawer'
import { EQUIPMENT_OPTIONS_LIST, ROOM_TYPE_OPTIONS } from '../../lib/api'

const EQUIPMENT_ICONS = {
  projecteur: Projector,
  tbi: Monitor,
  climatisation: Snowflake,
  acces_pmr: Accessibility,
  reseau: Wifi,
}

const USAGE_META = {
  cours: { label: 'Cours', color: 'var(--color-primary)' },
  examen: { label: 'Examen', color: 'var(--color-status-danger-text)' },
  evenement: { label: 'Événement', color: 'var(--color-status-warning-text)' },
  reunion: { label: 'Réunion', color: 'var(--color-primary)' },
  libre: { label: 'Usage libre', color: 'var(--color-text-secondary)' },
}

const ROOM_STATUS_OPTIONS = [
  { value: 'disponible', label: 'Disponible' },
  { value: 'occupe', label: 'Occupée' },
  { value: 'maintenance', label: 'En maintenance' },
]

function floorLabel(level) {
  if (Number(level) === 0) return 'RDC'
  return level == null ? 'Niveau non renseigné' : `Niveau ${level}`
}

function ownerLabel(room, entitiesById) {
  const owner = entitiesById.get(Number(room.entity_id))
  if (owner?.kind === 'faculte') return 'Faculté – usage commun'
  if (owner?.kind === 'administration') return 'Administration'

  const name = owner?.name || room.entity_name
  return name && name !== 'Non affectée' ? name : ''
}

function getRoomStatus(room, bookingsByRoom, now) {
  if (room.status === 'maintenance') return 'maintenance'
  const occupied = (bookingsByRoom[room.id] || []).some(
    (booking) =>
      new Date(booking.start_at).getTime() <= now &&
      new Date(booking.end_at).getTime() > now,
  )
  return occupied ? 'occupe' : 'disponible'
}

function timeLabel(date) {
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function roomBookingsToday(bookings, startOfDay, endOfDay) {
  return bookings
    .filter((booking) => {
      const start = new Date(booking.start_at)
      const end = new Date(booking.end_at)
      return (
        !Number.isNaN(start.getTime()) &&
        !Number.isNaN(end.getTime()) &&
        start < endOfDay &&
        end > startOfDay
      )
    })
    .map((booking) => {
      const start = new Date(booking.start_at)
      const end = new Date(booking.end_at)
      const clippedStart = new Date(Math.max(start.getTime(), startOfDay.getTime()))
      const clippedEnd = new Date(Math.min(end.getTime(), endOfDay.getTime()))
      const startMinutes = clippedStart.getHours() * 60 + clippedStart.getMinutes()
      const endMinutes = clippedEnd.getHours() * 60 + clippedEnd.getMinutes()
      const meta = USAGE_META[booking.usage] || {
        label: booking.usage || 'Réservation',
        color: 'var(--color-text-secondary)',
      }

      return {
        id: booking.id,
        label: meta.label,
        color: meta.color,
        start: clippedStart,
        end: clippedEnd,
        left: Math.max(0, ((startMinutes - 480) / 720) * 100),
        width: Math.max(0.7, ((endMinutes - startMinutes) / 720) * 100),
      }
    })
}

function ChartCard({ title, rows, suffix = '' }) {
  const maxValue = Math.max(1, ...rows.map((row) => row.value))

  return (
    <section
      aria-label={title}
      className="min-w-0 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3.5"
    >
      <h2 className="text-xs font-semibold text-[var(--color-text-primary)]">
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="mt-4 text-xs text-[var(--color-text-muted)]">
          Aucune donnée disponible.
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((row) => (
            <li
              key={row.label}
              title={`${row.label} : ${row.value}${suffix}`}
              className="grid grid-cols-[minmax(5rem,1fr)_minmax(4rem,2fr)_auto] items-center gap-2 text-[11px]"
            >
              <span className="truncate text-[var(--color-text-secondary)]">
                {row.label}
              </span>
              <span
                className="h-1.5 overflow-hidden rounded-full bg-[var(--color-bg-subtle)]"
                role="img"
                aria-label={`${row.label} : ${row.value}${suffix}`}
              >
                <span
                  className="block h-full rounded-full bg-[var(--color-primary)]"
                  style={{ width: `${(row.value / maxValue) * 100}%` }}
                />
              </span>
              <span className="min-w-8 text-right font-medium tabular-nums text-[var(--color-text-primary)]">
                {row.value}
                {suffix}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function SkeletonContent() {
  return (
    <div className="space-y-4" aria-label="Chargement des salles">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="h-[76px] animate-pulse rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg-surface)] motion-reduce:animate-none"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <div
            key={index}
            className="h-36 animate-pulse rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg-surface)] motion-reduce:animate-none"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="h-48 animate-pulse rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg-surface)] motion-reduce:animate-none"
          />
        ))}
      </div>
    </div>
  )
}

function RoomCard({
  room,
  owner,
  bookings,
  maxCapacity,
  now,
  onSelect,
}) {
  const isMaintenance = room.status === 'maintenance'
  const isOccupied = bookings.some((booking) => {
    const start = new Date(booking.start_at)
    const end = new Date(booking.end_at)
    return start.getTime() <= now && end.getTime() > now
  })
  const status = isMaintenance
    ? 'maintenance'
    : isOccupied
      ? 'occupe'
      : 'disponible'
  const statusText = {
    disponible: 'Disponible',
    occupe: 'Occupée',
    maintenance: 'En maintenance',
  }[status]
  const statusStyle = {
    disponible: {
      text: 'var(--color-status-success-text)',
      background: 'var(--color-status-success-bg)',
      dot: 'var(--color-primary)',
    },
    occupe: {
      text: 'var(--color-status-danger-text)',
      background: 'var(--color-status-danger-bg)',
      dot: 'var(--color-status-danger-text)',
    },
    maintenance: {
      text: 'var(--color-status-warning-text)',
      background: 'var(--color-status-warning-bg)',
      dot: 'var(--color-status-warning-text)',
    },
  }[status]
  const equipment = (room.equipment || [])
    .map((code) => {
      const option = EQUIPMENT_OPTIONS_LIST.find((item) => item.value === code)
      const Icon = EQUIPMENT_ICONS[code]
      return option && Icon ? { ...option, Icon } : null
    })
    .filter(Boolean)

  const startOfDay = new Date(now)
  startOfDay.setHours(8, 0, 0, 0)
  const endOfDay = new Date(now)
  endOfDay.setHours(20, 0, 0, 0)
  const timeline = roomBookingsToday(bookings, startOfDay, endOfDay)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`Ouvrir les détails de la salle ${room.code}`}
      className="group min-w-0 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3.5 text-left shadow-none transition-shadow duration-150 ease-out hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 motion-reduce:transition-none"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
          {room.code}
        </span>
        <span
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-medium"
          style={{
            color: statusStyle.text,
            backgroundColor: statusStyle.background,
          }}
        >
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: statusStyle.dot }}
          />
          {statusText}
        </span>
      </div>

      <p className="mt-1 truncate text-[11px] text-[var(--color-text-muted)]">
        {room.type_label || room.type || 'Salle'} · {floorLabel(room.level)}
      </p>

      {owner && (
        <span className="mt-2 inline-flex max-w-full truncate rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-secondary)]">
          {owner}
        </span>
      )}

      <div className="mt-3">
        <div className="flex items-baseline justify-between gap-2 text-[11px]">
          <span className="font-medium tabular-nums text-[var(--color-text-primary)]">
            {room.capacity_nominal ?? 0} places
          </span>
          <span className="text-[var(--color-text-muted)]">
            max {room.capacity_max ?? 0}
          </span>
        </div>
        <div
          className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--color-bg-subtle)]"
          role="img"
          aria-label={`Capacité nominale : ${room.capacity_nominal ?? 0} places`}
        >
          <span
            className="block h-full rounded-full bg-[var(--color-primary)]"
            style={{
              width: `${Math.min(
                100,
                (Number(room.capacity_nominal || 0) / maxCapacity) * 100,
              )}%`,
            }}
          />
        </div>
      </div>

      {equipment.length > 0 && (
        <ul
          aria-label="Équipements"
          className="mt-3 flex flex-wrap items-center gap-2 text-[var(--color-text-secondary)]"
        >
          {equipment.map(({ value, label, Icon }) => (
            <li key={value} title={label} aria-label={label}>
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </li>
          ))}
        </ul>
      )}

      {timeline.length > 0 && (
        <div className="mt-3 border-t border-[var(--color-border)] pt-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-medium text-[var(--color-text-secondary)]">
              Aujourd’hui
            </span>
            <span className="text-[9px] tabular-nums text-[var(--color-text-muted)]">
              08:00–20:00
            </span>
          </div>
          <div
            className="relative h-2 rounded-full bg-[var(--color-bg-subtle)]"
            role="img"
            aria-label={`Réservations aujourd’hui, de 08:00 à 20:00 : ${timeline.length}`}
          >
            {timeline.map((slot) => (
              <span
                key={slot.id}
                title={`${slot.label} · ${timeLabel(slot.start)}–${timeLabel(slot.end)}`}
                className="absolute top-0 h-full min-w-[2px] rounded-full"
                style={{
                  left: `${slot.left}%`,
                  width: `${slot.width}%`,
                  backgroundColor: slot.color,
                }}
              />
            ))}
          </div>
        </div>
      )}
    </button>
  )
}

export default function RoomsVisualView({
  rooms = [],
  scopeLabel,
  groupBy,
  showOwner = false,
  entities = [],
  bookingsByRoom = {},
  loading = false,
  error = '',
  onRetry,
  tableContent,
}) {
  const [view, setView] = useState('visual')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [selectedRoom, setSelectedRoom] = useState(null)
  const [now, setNow] = useState(0)
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setNow(Date.now()))
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearInterval(timer)
    }
  }, [])
  const entitiesById = useMemo(
    () => new Map(entities.map((entity) => [Number(entity.id), entity])),
    [entities],
  )
  const ownerByRoomId = useMemo(
    () => new Map(rooms.map((room) => [room.id, ownerLabel(room, entitiesById)])),
    [rooms, entitiesById],
  )

  const roomCounts = useMemo(() => {
    const counts = { disponible: 0, occupe: 0, maintenance: 0 }
    rooms.forEach((room) => {
      counts[getRoomStatus(room, bookingsByRoom, now)] += 1
    })
    return counts
  }, [rooms, bookingsByRoom, now])

  const departmentOptions = useMemo(() => {
    const owners = new Set(
      rooms.map((room) => ownerByRoomId.get(room.id)).filter(Boolean),
    )
    if (entities.some((entity) => entity.kind === 'faculte')) {
      owners.add('Faculté – usage commun')
    }
    return [...owners].sort((a, b) => a.localeCompare(b, 'fr'))
  }, [rooms, ownerByRoomId, entities])

  const filteredRooms = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('fr')
    return rooms.filter((room) => {
      const status = getRoomStatus(room, bookingsByRoom, now)
      if (typeFilter && room.type !== typeFilter) return false
      if (statusFilter && status !== statusFilter) return false
      if (
        showOwner &&
        departmentFilter &&
        ownerByRoomId.get(room.id) !== departmentFilter
      ) {
        return false
      }
      if (!query) return true
      return (
        String(room.code || '').toLocaleLowerCase('fr').includes(query) ||
        String(room.building_name || '').toLocaleLowerCase('fr').includes(query)
      )
    })
  }, [
    rooms,
    search,
    typeFilter,
    statusFilter,
    departmentFilter,
    showOwner,
    ownerByRoomId,
    bookingsByRoom,
    now,
  ])

  const typeChart = useMemo(() => {
    const counts = new Map()
    rooms.forEach((room) => {
      const label = room.type_label || room.type || 'Autre'
      counts.set(label, (counts.get(label) || 0) + 1)
    })
    return [...counts].map(([label, value]) => ({ label, value }))
  }, [rooms])

  const buildingCapacityChart = useMemo(() => {
    const totals = new Map()
    rooms.forEach((room) => {
      const label = room.building_name || 'Bâtiment'
      totals.set(label, (totals.get(label) || 0) + Number(room.capacity_nominal || 0))
    })
    return [...totals]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
  }, [rooms])

  const departmentChart = useMemo(() => {
    const counts = new Map()
    rooms.forEach((room) => {
      const label = ownerByRoomId.get(room.id)
      if (label) counts.set(label, (counts.get(label) || 0) + 1)
    })
    if (entities.some((entity) => entity.kind === 'faculte')) {
      counts.set('Faculté – usage commun', counts.get('Faculté – usage commun') || 0)
    }
    return [...counts]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'fr'))
  }, [rooms, ownerByRoomId, entities])

  const buildings = useMemo(() => {
    const groups = new Map()
    filteredRooms.forEach((room) => {
      const label = room.building_name || 'Bâtiment'
      if (!groups.has(label)) groups.set(label, [])
      groups.get(label).push(room)
    })
    return [...groups]
      .map(([name, buildingRooms]) => ({
        name,
        rooms: buildingRooms,
        floors: [...buildingRooms.reduce((map, room) => {
          const label = floorLabel(room.level)
          if (!map.has(label)) map.set(label, [])
          map.get(label).push(room)
          return map
        }, new Map())].sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true })),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  }, [filteredRooms])

  const totalCapacity = rooms.reduce(
    (total, room) => total + Number(room.capacity_nominal || 0),
    0,
  )
  const maxCapacity = Math.max(
    1,
    ...rooms.map((room) => Number(room.capacity_nominal || 0)),
  )
  const availablePercent = rooms.length
    ? Math.round((roomCounts.disponible / rooms.length) * 100)
    : 0
  const chartOne =
    groupBy === 'department'
      ? { title: 'Salles par département', rows: departmentChart }
      : { title: 'Répartition par type', rows: typeChart }
  const chartTwo =
    groupBy === 'department'
      ? { title: 'Répartition par type', rows: typeChart }
      : {
          title: 'Capacité par bâtiment',
          rows: buildingCapacityChart,
          suffix: ' pl.',
        }

  const showEmptyFilters =
    Boolean(search || typeFilter || statusFilter || departmentFilter)

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)]">
            {showOwner ? 'Salles' : 'Salles du département'}
          </h1>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            {scopeLabel} — {rooms.length} salles
          </p>
        </div>
        <div
          role="group"
          aria-label="Mode d’affichage des salles"
          className="inline-flex w-fit rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-0.5"
        >
          {[
            { value: 'visual', label: 'Vue visuelle' },
            { value: 'table', label: 'Tableau' },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={view === option.value}
              onClick={() => setView(option.value)}
              className={`rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] motion-reduce:transition-none ${
                view === option.value
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-4 py-3 text-xs text-[var(--color-status-danger-text)]"
        >
          <span>{error}</span>
          {onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Réessayer
            </Button>
          )}
        </div>
      )}

      {view === 'table' ? (
        tableContent
      ) : loading ? (
        <SkeletonContent />
      ) : (
        <>
          <section aria-label="Indicateurs des salles" className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
            {[
              { label: 'Salles', value: rooms.length, detail: 'dans le périmètre' },
              { label: 'Capacité totale', value: totalCapacity, detail: 'places nominales' },
              {
                label: 'Disponibles maintenant',
                value: roomCounts.disponible,
                detail: `${availablePercent} % du parc`,
              },
              {
                label: 'En maintenance',
                value: roomCounts.maintenance,
                detail: 'salles indisponibles',
              },
            ].map((metric) => (
              <div
                key={metric.label}
                className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-3.5 py-3"
              >
                <p className="text-[10px] font-medium text-[var(--color-text-muted)]">
                  {metric.label}
                </p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-lg font-semibold tabular-nums text-[var(--color-text-primary)]">
                    {metric.value}
                  </span>
                  <span className="truncate text-[10px] text-[var(--color-text-secondary)]">
                    {metric.detail}
                  </span>
                </div>
              </div>
            ))}
          </section>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <ChartCard title={chartOne.title} rows={chartOne.rows} />
            <ChartCard
              title={chartTwo.title}
              rows={chartTwo.rows}
              suffix={chartTwo.suffix}
            />
          </div>

          <section aria-label="Filtres des salles" className="space-y-2.5">
            <div className="relative max-w-lg">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher par code ou bâtiment..."
                aria-label="Rechercher par code ou bâtiment"
                className="h-9 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg-surface)] pr-3 pl-9 text-xs text-[var(--color-text-primary)] transition-colors duration-150 placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] motion-reduce:transition-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Filtrer par type">
                <span className="mr-1 text-[10px] font-medium text-[var(--color-text-muted)]">
                  Type
                </span>
                <button
                  type="button"
                  aria-pressed={!typeFilter}
                  onClick={() => setTypeFilter('')}
                  className={`rounded-full border px-2.5 py-1 text-[10px] transition-colors duration-150 motion-reduce:transition-none ${
                    !typeFilter
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)]'
                      : 'border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                  }`}
                >
                  Tous
                </button>
                {ROOM_TYPE_OPTIONS.map((type) => (
                  <button
                    key={type.value}
                    type="button"
                    aria-pressed={typeFilter === type.value}
                    onClick={() =>
                      setTypeFilter((current) =>
                        current === type.value ? '' : type.value,
                      )
                    }
                    className={`rounded-full border px-2.5 py-1 text-[10px] transition-colors duration-150 motion-reduce:transition-none ${
                      typeFilter === type.value
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)]'
                        : 'border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                    }`}
                  >
                    {type.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5" aria-label="Filtrer par statut">
                <span className="mr-1 text-[10px] font-medium text-[var(--color-text-muted)]">
                  Statut
                </span>
                <button
                  type="button"
                  aria-pressed={!statusFilter}
                  onClick={() => setStatusFilter('')}
                  className={`rounded-full border px-2.5 py-1 text-[10px] transition-colors duration-150 motion-reduce:transition-none ${
                    !statusFilter
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)]'
                      : 'border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                  }`}
                >
                  Tous
                </button>
                {ROOM_STATUS_OPTIONS.map((status) => (
                  <button
                    key={status.value}
                    type="button"
                    aria-pressed={statusFilter === status.value}
                    onClick={() =>
                      setStatusFilter((current) =>
                        current === status.value ? '' : status.value,
                      )
                    }
                    className={`rounded-full border px-2.5 py-1 text-[10px] transition-colors duration-150 motion-reduce:transition-none ${
                      statusFilter === status.value
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)]'
                        : 'border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                    }`}
                  >
                    {status.label}
                  </button>
                ))}
              </div>

              {showOwner && (
                <label className="flex items-center gap-2 text-[10px] font-medium text-[var(--color-text-secondary)]">
                  Département
                  <select
                    aria-label="Filtrer par département"
                    value={departmentFilter}
                    onChange={(event) => setDepartmentFilter(event.target.value)}
                    className="h-8 max-w-56 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2 text-xs text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                  >
                    <option value="">Tous les départements</option>
                    {departmentOptions.map((department) => (
                      <option key={department} value={department}>
                        {department}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {showEmptyFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setTypeFilter('')
                    setStatusFilter('')
                    setDepartmentFilter('')
                  }}
                  className="rounded px-2 py-1 text-[10px] font-medium text-[var(--color-primary)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                >
                  Effacer les filtres
                </button>
              )}
            </div>
          </section>

          {buildings.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="Aucune salle trouvée"
              description={
                showEmptyFilters
                  ? 'Aucune salle ne correspond à ces filtres.'
                  : 'Aucune salle n’est attribuée à ce périmètre.'
              }
            />
          ) : (
            <div className="space-y-3">
              {buildings.map((building, buildingIndex) => (
                <details
                  key={building.name}
                  defaultOpen={buildingIndex === 0}
                  className="overflow-hidden rounded-[6px] border border-[var(--color-border)] bg-[var(--color-bg-surface)]"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-xs font-semibold text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)]">
                    <span className="flex min-w-0 items-center gap-2">
                      <Building2 className="h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
                      <span className="truncate">{building.name}</span>
                      <span className="shrink-0 rounded-full bg-[var(--color-bg-subtle)] px-2 py-0.5 text-[10px] font-normal text-[var(--color-text-secondary)]">
                        {building.rooms.length}
                      </span>
                    </span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="space-y-2 border-t border-[var(--color-border)] p-2.5">
                    {building.floors.map(([floor, floorRooms], floorIndex) => (
                      <details
                        key={floor}
                        defaultOpen={buildingIndex === 0 && floorIndex === 0}
                        className="rounded-[6px] border border-[var(--color-border)]"
                      >
                        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-[11px] font-medium text-[var(--color-text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)]">
                          <span>{floor} · {floorRooms.length} salles</span>
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </summary>
                        <div className="grid grid-cols-1 gap-2 p-2 sm:grid-cols-2 lg:grid-cols-4">
                          {floorRooms.map((room) => (
                            <RoomCard
                              key={room.id}
                              room={room}
                              owner={showOwner ? ownerByRoomId.get(room.id) : ''}
                              bookings={bookingsByRoom[room.id] || []}
                              maxCapacity={maxCapacity}
                              now={now}
                              onSelect={() => setSelectedRoom(room)}
                            />
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          )}
        </>
      )}

      {selectedRoom && (
        <RoomDetailDrawer
          room={{
            ...selectedRoom,
            room_id: selectedRoom.id,
            availability: getRoomStatus(selectedRoom, bookingsByRoom, now) === 'disponible'
              ? 'libre'
              : getRoomStatus(selectedRoom, bookingsByRoom, now),
            building: selectedRoom.building_name,
            floor: floorLabel(selectedRoom.level),
            equipment_labels:
              selectedRoom.equipment_labels ||
              (selectedRoom.equipment || []).map(
                (code) =>
                  EQUIPMENT_OPTIONS_LIST.find((item) => item.value === code)?.label ||
                  code,
              ),
          }}
          onClose={() => setSelectedRoom(null)}
        />
      )}
    </div>
  )
}
