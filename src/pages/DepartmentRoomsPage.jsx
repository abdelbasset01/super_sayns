import { useCallback, useEffect, useMemo, useState } from 'react'
import { Building2 } from 'lucide-react'
import DataTable from '../components/ui/DataTable'
import RoomsVisualView from '../components/rooms/RoomsVisualView'
import { SelectInput } from '../components/ui/FormField'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import {
  getRoomUpcomingBookings,
  listDepartmentAllocations,
  listDepartmentRooms,
  ROOM_TYPE_OPTIONS,
} from '../lib/api'

export default function DepartmentRoomsPage() {
  const { user } = useAuth()
  const [rooms, setRooms] = useState([])
  const [allocations, setAllocations] = useState([])
  const [bookingsByRoom, setBookingsByRoom] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')

  const loadData = useCallback(async () => {
    if (!user?.entity_id) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [roomRows, allocRows] = await Promise.all([
        listDepartmentRooms(user.entity_id),
        listDepartmentAllocations(user.entity_id),
      ])
      const bookingEntries = await Promise.all(
        roomRows.map(async (room) => [
          room.id,
          await getRoomUpcomingBookings(room.id, user.role),
        ]),
      )
      setRooms(roomRows)
      setAllocations(allocRows)
      setBookingsByRoom(Object.fromEntries(bookingEntries))
    } catch (err) {
      setError(err.message || 'Impossible de charger les salles du département.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadData()
  }, [loadData])

  const allocByRoom = useMemo(() => {
    const map = new Map()
    allocations.forEach((a) => {
      if (!map.has(a.room_id)) map.set(a.room_id, [])
      map.get(a.room_id).push(a)
    })
    return map
  }, [allocations])

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rooms.filter((r) => {
      if (typeFilter && r.type !== typeFilter) return false
      if (!q) return true
      return (
        r.code.toLowerCase().includes(q) ||
        r.building_name.toLowerCase().includes(q) ||
        r.type_label.toLowerCase().includes(q)
      )
    })
  }, [rooms, search, typeFilter])

  const columns = [
    {
      key: 'code',
      label: 'Code',
      render: (r) => (
        <span className="font-semibold text-[var(--color-primary)]">
          {r.code}
        </span>
      ),
    },
    {
      key: 'building_name',
      label: 'Bâtiment & Niveau',
      render: (r) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {r.building_name}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {r.level === 0 ? 'RDC' : `Niveau ${r.level}`}
          </p>
        </div>
      ),
    },
    {
      key: 'type_label',
      label: 'Type',
      render: (r) => r.type_label,
    },
    {
      key: 'capacity',
      label: 'Capacité',
      render: (r) => (
        <span className="tabular-nums">
          {r.capacity_nominal} / max {r.capacity_max}
        </span>
      ),
    },
    {
      key: 'allocations',
      label: 'Spécialités / Années affectées',
      render: (r) => {
        const list = allocByRoom.get(r.id) || []
        if (list.length === 0) {
          return (
            <span className="text-[11px] text-[var(--color-text-muted)]">
              Non affectée
            </span>
          )
        }
        return (
          <div className="flex flex-wrap gap-1">
            {list.map((a) => (
              <span
                key={a.id}
                className="rounded border border-[var(--color-border)] bg-[var(--color-primary-soft)]/50 px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-primary-dark)]"
              >
                {a.academic_year} • {a.specialty}
              </span>
            ))}
          </div>
        )
      },
    },
    {
      key: 'status',
      label: 'Statut',
      render: (r) => (
        <StatusBadge
          label={r.status === 'maintenance' ? 'En maintenance' : 'Disponible'}
          tone={r.status === 'maintenance' ? 'neutral' : 'success'}
        />
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <RoomsVisualView
        rooms={rooms}
        scopeLabel={user?.department || 'Votre département'}
        groupBy="type"
        showOwner={false}
        bookingsByRoom={bookingsByRoom}
        loading={loading}
        error={error}
        onRetry={loadData}
        tableContent={
          <div className="space-y-4">
            <SearchFilterBar
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Rechercher par code ou bâtiment..."
              hasActiveFilters={Boolean(search.trim() || typeFilter)}
              onReset={() => {
                setSearch('')
                setTypeFilter('')
              }}
            >
              <SelectInput
                aria-label="Filtrer par type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full sm:w-48"
              >
                <option value="">Tous les types</option>
                {ROOM_TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </SelectInput>
            </SearchFilterBar>

            <DataTable
              columns={columns}
              rows={filteredRooms}
              loading={loading}
              minWidthClass="min-w-[680px]"
              emptyIcon={Building2}
              emptyTitle="Aucune salle attribuée à votre département"
              emptyDescription="Le Doyen de la faculté peut vous attribuer des salles depuis la page Répartition des salles."
            />
          </div>
        }
      />
    </div>
  )
}
