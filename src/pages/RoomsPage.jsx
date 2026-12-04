import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Eye } from 'lucide-react'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import Pagination from '../components/ui/Pagination'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import {
  BUILDINGS,
  INITIAL_ROOMS,
  ROOM_STATUS_META,
  ROOM_TYPES,
} from '../data/mockRooms'

const PAGE_SIZE = 8

export default function RoomsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialStatus = searchParams.get('statut') || 'all'

  const [search, setSearch] = useState('')
  const [buildingFilter, setBuildingFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [capacityFilter, setCapacityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState(initialStatus)
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedRoom, setSelectedRoom] = useState(null)

  const filteredRooms = useMemo(() => {
    const query = search.trim().toLowerCase()
    return INITIAL_ROOMS.filter((room) => {
      const matchesSearch =
        !query ||
        room.code.toLowerCase().includes(query) ||
        room.name.toLowerCase().includes(query) ||
        room.department.toLowerCase().includes(query)
      const matchesBuilding =
        buildingFilter === 'all' || room.building === buildingFilter
      const matchesType = typeFilter === 'all' || room.type === typeFilter
      const matchesStatus =
        statusFilter === 'all' || room.status === statusFilter
      const matchesCapacity =
        capacityFilter === 'all' ||
        (capacityFilter === 'small' && room.nominalCapacity <= 30) ||
        (capacityFilter === 'medium' &&
          room.nominalCapacity > 30 &&
          room.nominalCapacity <= 60) ||
        (capacityFilter === 'large' && room.nominalCapacity > 60)

      return (
        matchesSearch &&
        matchesBuilding &&
        matchesType &&
        matchesStatus &&
        matchesCapacity
      )
    })
  }, [search, buildingFilter, typeFilter, statusFilter, capacityFilter])

  const totalPages = Math.max(1, Math.ceil(filteredRooms.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedRooms = filteredRooms.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const hasActiveFilters =
    Boolean(search.trim()) ||
    buildingFilter !== 'all' ||
    typeFilter !== 'all' ||
    capacityFilter !== 'all' ||
    statusFilter !== 'all'

  const handleReset = () => {
    setSearch('')
    setBuildingFilter('all')
    setTypeFilter('all')
    setCapacityFilter('all')
    setStatusFilter('all')
    setCurrentPage(1)
    if (searchParams.has('statut')) {
      setSearchParams({})
    }
  }

  const columns = [
    {
      key: 'code',
      label: 'Code & libellé',
      render: (room) => (
        <div>
          <span className="font-mono text-xs font-semibold text-[var(--color-navy)]">
            {room.code}
          </span>
          <p className="text-xs font-medium text-[var(--color-text-primary)]">
            {room.name}
          </p>
        </div>
      ),
    },
    {
      key: 'building',
      label: 'Bâtiment & étage',
      render: (room) => (
        <div>
          <p className="text-xs text-[var(--color-text-primary)]">
            {room.building}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {room.floor} • {room.type}
          </p>
        </div>
      ),
    },
    {
      key: 'capacity',
      label: 'Capacité',
      render: (room) => (
        <span className="tabular-nums text-[var(--color-text-primary)]">
          <strong>{room.nominalCapacity}</strong>{' '}
          <span className="text-[var(--color-text-muted)]">
            (max {room.maxCapacity})
          </span>
        </span>
      ),
    },
    {
      key: 'equipment',
      label: 'Équipements',
      render: (room) => (
        <div className="flex max-w-[240px] flex-wrap gap-1">
          {room.equipment.slice(0, 2).map((eq) => (
            <span
              key={eq}
              className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--color-text-secondary)]"
            >
              {eq}
            </span>
          ))}
          {room.equipment.length > 2 && (
            <span className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--color-text-muted)]">
              +{room.equipment.length - 2}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Statut',
      render: (room) => {
        const meta = ROOM_STATUS_META[room.status] || {
          label: room.status,
          tone: 'neutral',
        }
        return <StatusBadge label={meta.label} tone={meta.tone} dot />
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (room) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            setSelectedRoom(room)
          }}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Fiche
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inventaire des salles"
        subtitle={`${filteredRooms.length} local${filteredRooms.length > 1 ? 'aux' : ''} sur ${INITIAL_ROOMS.length} recensés dans le référentiel.`}
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val)
          setCurrentPage(1)
        }}
        searchPlaceholder="Rechercher par code salle, nom ou département..."
        hasActiveFilters={hasActiveFilters}
        onReset={handleReset}
        filters={[
          {
            id: 'building',
            label: 'Filtrer par bâtiment',
            value: buildingFilter,
            onChange: (val) => {
              setBuildingFilter(val)
              setCurrentPage(1)
            },
            options: [
              { value: 'all', label: 'Tous les bâtiments' },
              ...BUILDINGS.map((b) => ({ value: b.name, label: b.name })),
            ],
          },
          {
            id: 'capacity',
            label: 'Filtrer par capacité',
            value: capacityFilter,
            onChange: (val) => {
              setCapacityFilter(val)
              setCurrentPage(1)
            },
            options: [
              { value: 'all', label: 'Toutes capacités' },
              { value: 'small', label: '≤ 30 places' },
              { value: 'medium', label: '31 – 60 places' },
              { value: 'large', label: '> 60 places' },
            ],
          },
          {
            id: 'type',
            label: 'Filtrer par type',
            value: typeFilter,
            onChange: (val) => {
              setTypeFilter(val)
              setCurrentPage(1)
            },
            options: [
              { value: 'all', label: 'Tous les types' },
              ...ROOM_TYPES.map((t) => ({ value: t, label: t })),
            ],
          },
          {
            id: 'status',
            label: 'Filtrer par statut',
            value: statusFilter,
            onChange: (val) => {
              setStatusFilter(val)
              setCurrentPage(1)
            },
            options: [
              { value: 'all', label: 'Tous les statuts' },
              { value: 'available', label: 'Disponible' },
              { value: 'occupied', label: 'Occupée' },
              { value: 'maintenance', label: 'En maintenance' },
            ],
          },
        ]}
      />

      <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
        <div className="[&>div]:rounded-none [&>div]:border-0">
          <DataTable
            columns={columns}
            rows={paginatedRooms}
            minWidthClass="min-w-[780px]"
            emptyTitle="Aucune salle trouvée"
            emptyDescription="Aucun local ne correspond aux filtres sélectionnés."
            onResetFilters={handleReset}
            onRowClick={(room) => setSelectedRoom(room)}
          />
        </div>
        <Pagination
          currentPage={safePage}
          totalItems={filteredRooms.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
        />
      </div>

      <Modal
        isOpen={Boolean(selectedRoom)}
        onClose={() => setSelectedRoom(null)}
        title={selectedRoom ? `${selectedRoom.code} — ${selectedRoom.name}` : ''}
        subtitle={
          selectedRoom
            ? `${selectedRoom.building} • ${selectedRoom.floor}`
            : ''
        }
      >
        {selectedRoom && (
          <div className="space-y-4 text-xs">
            <dl className="grid grid-cols-1 divide-y divide-[var(--color-border)] rounded-md border border-[var(--color-border)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="p-3">
                <dt className="text-[var(--color-text-muted)]">Statut opérationnel</dt>
                <dd className="mt-1">
                  <StatusBadge
                    label={
                      ROOM_STATUS_META[selectedRoom.status]?.label ||
                      selectedRoom.status
                    }
                    tone={
                      ROOM_STATUS_META[selectedRoom.status]?.tone || 'neutral'
                    }
                    dot
                  />
                </dd>
              </div>
              <div className="p-3">
                <dt className="text-[var(--color-text-muted)]">Capacité d’accueil</dt>
                <dd className="mt-1 font-semibold tabular-nums text-[var(--color-text-primary)]">
                  {selectedRoom.nominalCapacity} places nominales /{' '}
                  {selectedRoom.maxCapacity} max
                </dd>
              </div>
            </dl>

            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
                <dt className="text-[var(--color-text-muted)]">Catégorie</dt>
                <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                  {selectedRoom.type}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
                <dt className="text-[var(--color-text-muted)]">Entité affectataire</dt>
                <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                  {selectedRoom.department}
                </dd>
              </div>
            </dl>

            <div>
              <h3 className="font-medium text-[var(--color-text-secondary)]">
                Équipements recensés
              </h3>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {selectedRoom.equipment.map((eq) => (
                  <li
                    key={eq}
                    className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs text-[var(--color-text-primary)]"
                  >
                    {eq}
                  </li>
                ))}
              </ul>
            </div>

            {selectedRoom.maintenanceNote && (
              <div className="rounded-md border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-[var(--color-danger)]">
                <strong>Indisponibilité signalée :</strong>{' '}
                {selectedRoom.maintenanceNote}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
