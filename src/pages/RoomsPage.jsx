import { useCallback, useEffect, useMemo, useState } from 'react'
import RoomDetailDrawer from '../components/rooms/RoomDetailDrawer'
import BookingModal from '../components/rooms/BookingModal'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import EmptyState from '../components/ui/EmptyState'
import {
  FormField,
  SelectInput,
  TextInput,
} from '../components/ui/FormField'
import PageHeader from '../components/ui/PageHeader'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import {
  EQUIPMENT_OPTIONS_LIST,
  getSearchBuildings,
  listBuildings,
  listEntities,
  ROOM_TYPE_OPTIONS,
  roomAvailability,
} from '../lib/api'

function getDefaultDate() {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

const AVAILABILITY_BADGE = {
  libre: { label: 'Libre', tone: 'success' },
  occupe: { label: 'Occupée', tone: 'danger' },
  maintenance: { label: 'En maintenance', tone: 'neutral' },
}

const TILE_STATUS_CLASSES = {
  libre:
    'border-[var(--color-status-success-border)] bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]',
  occupe:
    'border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)]',
  maintenance:
    'border-[var(--color-status-neutral-border)] bg-[var(--color-status-neutral-bg)] text-[var(--color-status-neutral-text)]',
}

export default function RoomsPage() {
  const { user } = useAuth()
  const isRectorat = user?.role === 'rectorat'
  const [buildings, setBuildings] = useState(() => getSearchBuildings())
  const [faculties, setFaculties] = useState([])
  const [facultyId, setFacultyId] = useState('')

  // Filtres
  const [date, setDate] = useState(getDefaultDate)
  const [startTime, setStartTime] = useState('08:30')
  const [endTime, setEndTime] = useState('10:30')
  const [minCapacity, setMinCapacity] = useState('')
  const [roomType, setRoomType] = useState('')
  const [buildingId, setBuildingId] = useState('')
  const [equipment, setEquipment] = useState([])
  const [onlyFree, setOnlyFree] = useState(false)

  // Affichage et données
  const [viewMode, setViewMode] = useState('liste')
  const [planBuildingName, setPlanBuildingName] = useState('')

  useEffect(() => {
    let active = true
    listBuildings()
      .then((rows) => {
        if (active && rows.length > 0) {
          setBuildings(rows)
          setPlanBuildingName((prev) => prev || rows[0].name)
        }
      })
      .catch(() => {})
    if (isRectorat) {
      listEntities()
        .then((rows) => {
          if (active) {
            setFaculties(rows.filter((e) => e.kind === 'faculte'))
          }
        })
        .catch(() => {})
    }
    return () => {
      active = false
    }
  }, [isRectorat])

  const visibleBuildings = useMemo(
    () =>
      facultyId
        ? buildings.filter((b) => String(b.faculty_id) === String(facultyId))
        : buildings,
    [buildings, facultyId],
  )
  const [rooms, setRooms] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchError, setSearchError] = useState('')
  const [refreshTick, setRefreshTick] = useState(0)

  // Panneau détail + modale réservation
  const [selectedRoom, setSelectedRoom] = useState(null)
  const [bookingRoom, setBookingRoom] = useState(null)

  const timeInvalid = !startTime || !endTime || endTime <= startTime

  const fetchRooms = useCallback(async () => {
    if (timeInvalid) {
      setSearchError(
        'L’heure de fin doit être postérieure à l’heure de début.',
      )
      setRooms([])
      setLoading(false)
      return
    }

    setSearchError('')
    setLoading(true)
    try {
      const startIso = `${date}T${startTime}:00`
      const endIso = `${date}T${endTime}:00`
      const rows = await roomAvailability(
        startIso,
        endIso,
        minCapacity ? Number(minCapacity) : null,
        equipment,
        buildingId ? Number(buildingId) : null,
        roomType || null,
        onlyFree,
        facultyId ? Number(facultyId) : null,
      )
      setRooms(rows)
    } catch (err) {
      setSearchError(
        err.message || 'Impossible de charger la disponibilité des salles.',
      )
    } finally {
      setLoading(false)
    }
  }, [
    date,
    startTime,
    endTime,
    minCapacity,
    equipment,
    buildingId,
    roomType,
    onlyFree,
    facultyId,
    timeInvalid,
  ])

  // Debounce 250 ms sur tout changement de filtre
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRooms()
    }, 250)
    return () => clearTimeout(timer)
  }, [fetchRooms, refreshTick])

  const handleToggleEquipment = (code) => {
    setEquipment((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    )
  }

  const handleResetFilters = () => {
    setDate(getDefaultDate())
    setStartTime('08:30')
    setEndTime('10:30')
    setMinCapacity('')
    setRoomType('')
    setBuildingId('')
    setEquipment([])
    setOnlyFree(false)
    setSearchError('')
  }

  // Groupement par étage pour le plan par bâtiment (1 bâtiment à la fois)
  const effectivePlanBuilding = useMemo(() => {
    if (buildingId) {
      const match = buildings.find((b) => String(b.id) === String(buildingId))
      if (match) return match.name
    }
    return planBuildingName || buildings[0]?.name || ''
  }, [buildingId, buildings, planBuildingName])

  const roomsByFloor = useMemo(() => {
    const inBuilding = rooms.filter(
      (r) => r.building === effectivePlanBuilding,
    )
    const map = new Map()
    inBuilding.forEach((room) => {
      if (!map.has(room.floor)) {
        map.set(room.floor, [])
      }
      map.get(room.floor).push(room)
    })
    return Array.from(map.entries()).map(([floor, items]) => ({
      floor,
      items,
    }))
  }, [rooms, effectivePlanBuilding])

  const columns = [
    {
      key: 'code',
      label: 'Code',
      render: (room) => (
        <span className="font-semibold text-[var(--color-primary)]">
          {room.code}
        </span>
      ),
    },
    {
      key: 'building',
      label: 'Bâtiment et étage',
      render: (room) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {room.building}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {room.floor}
          </p>
        </div>
      ),
    },
    {
      key: 'type_label',
      label: 'Type',
      render: (room) => room.type_label,
    },
    {
      key: 'capacity',
      label: 'Capacité',
      render: (room) => (
        <span className="tabular-nums">
          <strong>{room.capacity_nominal}</strong>{' '}
          <span className="text-[var(--color-text-muted)]">
            (max {room.capacity_max})
          </span>
        </span>
      ),
    },
    {
      key: 'equipment',
      label: 'Équipements',
      render: (room) => (
        <div className="flex max-w-[260px] flex-wrap gap-1">
          {room.equipment_labels.length === 0 ? (
            <span className="text-[11px] text-[var(--color-text-muted)]">
              Aucun
            </span>
          ) : (
            room.equipment_labels.map((label) => (
              <span
                key={label}
                className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--color-text-primary)]"
              >
                {label}
              </span>
            ))
          )}
        </div>
      ),
    },
    {
      key: 'availability',
      label: 'Statut',
      render: (room) => {
        const meta =
          AVAILABILITY_BADGE[room.availability] || AVAILABILITY_BADGE.libre
        return <StatusBadge label={meta.label} tone={meta.tone} />
      },
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (room) => {
        if (room.availability === 'maintenance') {
          return (
            <span className="text-[11px] text-[var(--color-text-muted)]">
              —
            </span>
          )
        }
        const isOccupied = room.availability === 'occupe'
        return (
          <Button
            type="button"
            variant={isOccupied ? 'secondary' : 'primary'}
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              setBookingRoom(room)
            }}
          >
            {isOccupied ? 'Demander ce créneau' : 'Réserver'}
          </Button>
        )
      },
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Rechercher une salle"
        subtitle="Consultez la disponibilité en temps réel selon votre créneau et réservez un espace libre."
        actions={
          <div
            className="inline-flex rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-0.5"
            role="group"
            aria-label="Mode d’affichage des résultats"
          >
            <button
              type="button"
              onClick={() => setViewMode('liste')}
              aria-pressed={viewMode === 'liste'}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'liste'
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              Liste
            </button>
            <button
              type="button"
              onClick={() => setViewMode('plan')}
              aria-pressed={viewMode === 'plan'}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'plan'
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              Plan par bâtiment
            </button>
          </div>
        }
      />

      {/* Panneau de filtres */}
      <section
        aria-label="Critères de recherche"
        className="space-y-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3.5 text-left sm:p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <FormField label="Date" htmlFor="filter-date">
            <TextInput
              id="filter-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </FormField>

          <FormField label="Heure de début" htmlFor="filter-start">
            <TextInput
              id="filter-start"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </FormField>

          <FormField
            label="Heure de fin"
            htmlFor="filter-end"
            error={timeInvalid ? 'Doit être après le début' : undefined}
          >
            <TextInput
              id="filter-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </FormField>

          <FormField label="Capacité min." htmlFor="filter-cap">
            <TextInput
              id="filter-cap"
              type="number"
              min={1}
              value={minCapacity}
              onChange={(e) => setMinCapacity(e.target.value)}
              placeholder="Ex. : 30"
            />
          </FormField>

          <FormField label="Type de salle" htmlFor="filter-type">
            <SelectInput
              id="filter-type"
              value={roomType}
              onChange={(e) => setRoomType(e.target.value)}
            >
              <option value="">Tous les types</option>
              {ROOM_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SelectInput>
          </FormField>

          {isRectorat && (
            <FormField label="Faculté" htmlFor="filter-faculty">
              <SelectInput
                id="filter-faculty"
                value={facultyId}
                onChange={(e) => {
                  setFacultyId(e.target.value)
                  setBuildingId('')
                }}
              >
                <option value="">Toutes les facultés</option>
                {faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          )}

          <FormField label="Bâtiment" htmlFor="filter-building">
            <SelectInput
              id="filter-building"
              value={buildingId}
              onChange={(e) => setBuildingId(e.target.value)}
            >
              <option value="">Tous les bâtiments</option>
              {visibleBuildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </SelectInput>
          </FormField>
        </div>

        {/* Équipements + switch Salles libres uniquement */}
        <div className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-3 lg:flex-row lg:items-center lg:justify-between">
          <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="mr-2 text-xs font-medium text-[var(--color-text-secondary)]">
              Équipements :
            </legend>
            {EQUIPMENT_OPTIONS_LIST.map((eq) => (
              <label
                key={eq.value}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
              >
                <input
                  type="checkbox"
                  checked={equipment.includes(eq.value)}
                  onChange={() => handleToggleEquipment(eq.value)}
                  className="accent-[var(--color-primary)]"
                />
                <span>{eq.label}</span>
              </label>
            ))}
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--color-text-primary)]">
              <input
                type="checkbox"
                role="switch"
                aria-checked={onlyFree}
                checked={onlyFree}
                onChange={(e) => setOnlyFree(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              <span>Salles libres uniquement</span>
            </label>

            <Button variant="ghost" size="sm" onClick={handleResetFilters}>
              Réinitialiser
            </Button>
          </div>
        </div>
      </section>

      {searchError && (
        <div
          role="alert"
          className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3.5 py-2.5 text-left text-xs text-[var(--color-status-danger-text)]"
        >
          {searchError}
        </div>
      )}

      {/* Compteur de résultats */}
      <div className="flex items-center justify-between text-left text-xs text-[var(--color-text-secondary)]">
        <p className="tabular-nums">
          <strong className="text-[var(--color-text-primary)]">
            {rooms.length}
          </strong>{' '}
          salle{rooms.length > 1 ? 's' : ''} trouvée{rooms.length > 1 ? 's' : ''}
        </p>
      </div>

      {/* Résultats : Liste ou Plan par bâtiment */}
      {!loading && rooms.length === 0 && !timeInvalid ? (
        <EmptyState
          title="Aucune salle ne correspond à ces critères"
          description="Modifiez vos filtres ou élargissez votre créneau horaire."
          actionLabel="Réinitialiser les filtres"
          onAction={handleResetFilters}
        />
      ) : viewMode === 'liste' ? (
        <DataTable
          columns={columns}
          rows={rooms}
          keyField="room_id"
          minWidthClass="min-w-[740px]"
          maxHeightClass="max-h-[540px]"
          loading={loading}
          emptyTitle="Aucune salle ne correspond à ces critères"
          onResetFilters={handleResetFilters}
          onRowClick={(room) => setSelectedRoom(room)}
        />
      ) : (
        <section
          aria-label="Plan par bâtiment"
          className="space-y-4 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-left"
        >
          <div className="flex flex-col gap-3 border-b border-[var(--color-border)] pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="plan-building-select"
                className="text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Bâtiment affiché :
              </label>
              <SelectInput
                id="plan-building-select"
                value={effectivePlanBuilding}
                onChange={(e) => {
                  setPlanBuildingName(e.target.value)
                  if (buildingId) setBuildingId('')
                }}
                className="w-auto min-w-[240px]"
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </SelectInput>
            </div>

            {/* Légende visible */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-[var(--color-text-secondary)]">
                Légende :
              </span>
              <StatusBadge label="Libre" tone="success" />
              <StatusBadge label="Occupée" tone="danger" />
              <StatusBadge label="En maintenance" tone="neutral" />
            </div>
          </div>

          {roomsByFloor.length === 0 ? (
            <EmptyState
              title="Aucune salle ne correspond à ces critères"
              description={`Aucune salle trouvée dans ${effectivePlanBuilding} avec les filtres actifs.`}
              actionLabel="Réinitialiser les filtres"
              onAction={handleResetFilters}
            />
          ) : (
            <div className="space-y-5">
              {roomsByFloor.map((group) => (
                <div key={group.floor} className="space-y-2">
                  <h2 className="border-b border-[var(--color-border)] pb-1 text-xs font-semibold text-[var(--color-text-primary)]">
                    {group.floor}
                  </h2>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {group.items.map((room) => {
                      const badge =
                        AVAILABILITY_BADGE[room.availability] ||
                        AVAILABILITY_BADGE.libre
                      const tileTone =
                        TILE_STATUS_CLASSES[room.availability] ||
                        TILE_STATUS_CLASSES.libre
                      const isMaintenance = room.availability === 'maintenance'
                      const isOccupied = room.availability === 'occupe'
                      return (
                        <div
                          key={room.room_id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedRoom(room)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setSelectedRoom(room)
                            }
                          }}
                          className={`flex cursor-pointer flex-col justify-between rounded border p-3 text-left transition-colors hover:opacity-95 ${tileTone}`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-sm font-semibold">
                                {room.code}
                              </span>
                              <span className="rounded border border-current/25 bg-white/75 px-1.5 py-0.5 text-[11px] font-semibold">
                                {badge.label}
                              </span>
                            </div>
                            <p className="mt-1 text-xs">{room.type_label}</p>
                            <p className="mt-1 text-[11px] tabular-nums">
                              {room.capacity_nominal} places (max{' '}
                              {room.capacity_max})
                            </p>
                          </div>

                          {!isMaintenance && (
                            <div className="mt-3 pt-2 border-t border-current/15">
                              <Button
                                type="button"
                                variant={isOccupied ? 'secondary' : 'primary'}
                                size="sm"
                                className="w-full justify-center"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setBookingRoom(room)
                                }}
                              >
                                {isOccupied ? 'Demander ce créneau' : 'Réserver'}
                              </Button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Panneau latéral de détail */}
      <RoomDetailDrawer
        room={selectedRoom}
        onClose={() => setSelectedRoom(null)}
        onBook={(room) => {
          setSelectedRoom(null)
          setBookingRoom(room)
        }}
      />

      {/* Modale de réservation */}
      <BookingModal
        room={bookingRoom}
        date={date}
        startTime={startTime}
        endTime={endTime}
        onClose={() => setBookingRoom(null)}
        onSuccess={() => setRefreshTick((t) => t + 1)}
      />
    </div>
  )
}
