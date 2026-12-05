import { useCallback, useEffect, useMemo, useState } from 'react'
import { Building2, Pencil, Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import RoomsVisualView from '../components/rooms/RoomsVisualView'
import {
  FormField,
  SelectInput,
  TextInput,
} from '../components/ui/FormField'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import {
  createRoom,
  EQUIPMENT_OPTIONS_LIST,
  getRoomUpcomingBookings,
  getSearchBuildings,
  listAdminRooms,
  listBuildings,
  listEntities,
  ROOM_TYPE_OPTIONS,
  updateRoom,
} from '../lib/api'

const INITIAL_FORM = {
  code: '',
  building_id: '',
  level: 0,
  type: 'salle_td_tp',
  capacity_nominal: 30,
  capacity_max: 35,
  equipment: [],
  entity_id: '',
  status: 'disponible',
}

export default function ManageRoomsPage() {
  const { user } = useAuth()
  const canEditRooms = user?.role === 'ats' || user?.role === 'rectorat'

  const [rooms, setRooms] = useState([])
  const [buildings, setBuildings] = useState([])
  const [entities, setEntities] = useState([])
  const [bookingsByRoom, setBookingsByRoom] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [buildingFilter, setBuildingFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingRoom, setEditingRoom] = useState(null)
  const [form, setForm] = useState(INITIAL_FORM)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [roomRows, bldRows, entRows] = await Promise.all([
        listAdminRooms(),
        listBuildings().catch(() => getSearchBuildings()),
        listEntities(),
      ])
      const bookingEntries =
        user?.role === 'faculte'
          ? await Promise.all(
              roomRows.map(async (room) => [
                room.id,
                await getRoomUpcomingBookings(room.id, user.role),
              ]),
            )
          : []
      setRooms(roomRows)
      setBuildings(bldRows)
      setEntities(entRows)
      setBookingsByRoom(Object.fromEntries(bookingEntries))
    } catch (err) {
      setError(err.message || 'Impossible de charger les salles.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rooms.filter((room) => {
      if (buildingFilter && String(room.building_id) !== String(buildingFilter)) {
        return false
      }
      if (statusFilter && room.status !== statusFilter) {
        return false
      }
      if (!q) return true
      return (
        room.code.toLowerCase().includes(q) ||
        room.building_name.toLowerCase().includes(q) ||
        room.entity_name.toLowerCase().includes(q) ||
        room.type_label.toLowerCase().includes(q)
      )
    })
  }, [rooms, search, buildingFilter, statusFilter])

  const openCreateModal = () => {
    setEditingRoom(null)
    setForm({
      ...INITIAL_FORM,
      building_id: buildings[0]?.id ? String(buildings[0].id) : '',
      entity_id: entities[0]?.id ? String(entities[0].id) : '',
    })
    setFormError('')
    setModalOpen(true)
  }

  const openEditModal = (room) => {
    setEditingRoom(room)
    setForm({
      code: room.code,
      building_id: String(room.building_id || ''),
      level: room.level ?? 0,
      type: room.type || 'salle_td_tp',
      capacity_nominal: room.capacity_nominal,
      capacity_max: room.capacity_max,
      equipment: room.equipment || [],
      entity_id: room.entity_id ? String(room.entity_id) : '',
      status: room.status || 'disponible',
    })
    setFormError('')
    setModalOpen(true)
  }

  const toggleEquipment = (code) => {
    setForm((prev) => ({
      ...prev,
      equipment: prev.equipment.includes(code)
        ? prev.equipment.filter((c) => c !== code)
        : [...prev.equipment, code],
    }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setFormError('')

    if (!form.code.trim()) {
      setFormError('Le code de la salle est obligatoire.')
      return
    }
    if (!form.building_id) {
      setFormError('Veuillez sélectionner un bâtiment.')
      return
    }
    const nominal = Number(form.capacity_nominal)
    const maxCap = Number(form.capacity_max)
    if (!nominal || nominal < 1) {
      setFormError('La capacité nominale doit être supérieure à 0.')
      return
    }
    if (!maxCap || maxCap < nominal) {
      setFormError('La capacité maximale doit être supérieure ou égale à la capacité nominale.')
      return
    }

    setSaving(true)
    setFeedback('')
    try {
      if (editingRoom) {
        await updateRoom(editingRoom.id, form)
        setFeedback(`Salle ${form.code.trim()} mise à jour.`)
      } else {
        await createRoom(form)
        setFeedback(`Salle ${form.code.trim()} créée avec succès.`)
      }
      setModalOpen(false)
      await loadData()
    } catch (err) {
      setFormError(err.message || 'Impossible d’enregistrer la salle.')
    } finally {
      setSaving(false)
    }
  }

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
      label: 'Bâtiment & Niveau',
      render: (room) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {room.building_name}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {room.level === 0 ? 'RDC' : `Niveau ${room.level}`}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      label: 'Type',
      render: (room) => room.type_label,
    },
    {
      key: 'capacity',
      label: 'Capacité',
      render: (room) => (
        <span className="tabular-nums">
          {room.capacity_nominal} / max {room.capacity_max}
        </span>
      ),
    },
    {
      key: 'entity',
      label: 'Entité',
      render: (room) => room.entity_name,
    },
    {
      key: 'equipment',
      label: 'Équipements',
      render: (room) =>
        room.equipment_labels.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {room.equipment_labels.map((label) => (
              <span
                key={label}
                className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-secondary)]"
              >
                {label}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-[11px] text-[var(--color-text-muted)]">Aucun</span>
        ),
    },
    {
      key: 'status',
      label: 'Statut',
      render: (room) => (
        <StatusBadge
          label={room.status === 'maintenance' ? 'En maintenance' : 'Disponible'}
          tone={room.status === 'maintenance' ? 'neutral' : 'success'}
        />
      ),
    },
    ...(canEditRooms
      ? [
          {
            key: 'actions',
            label: 'Actions',
            render: (room) => (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => openEditModal(room)}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Modifier
              </Button>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-5">
      {user?.role === 'faculte' ? (
        <RoomsVisualView
          rooms={rooms}
          scopeLabel={user.department || 'Votre faculté'}
          groupBy="department"
          showOwner
          entities={entities}
          bookingsByRoom={bookingsByRoom}
          loading={loading}
          error={error}
          onRetry={loadData}
          tableContent={
            <div className="space-y-4">
              <SearchFilterBar
                searchValue={search}
                onSearchChange={setSearch}
                searchPlaceholder="Rechercher par code, bâtiment, type ou entité..."
                hasActiveFilters={Boolean(search.trim() || buildingFilter || statusFilter)}
                onReset={() => {
                  setSearch('')
                  setBuildingFilter('')
                  setStatusFilter('')
                }}
              >
                <SelectInput
                  aria-label="Filtrer par bâtiment"
                  value={buildingFilter}
                  onChange={(e) => setBuildingFilter(e.target.value)}
                  className="w-full sm:w-52"
                >
                  <option value="">Tous les bâtiments</option>
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </SelectInput>

                <SelectInput
                  aria-label="Filtrer par statut"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full sm:w-44"
                >
                  <option value="">Tous les statuts</option>
                  <option value="disponible">Disponible</option>
                  <option value="maintenance">En maintenance</option>
                </SelectInput>
              </SearchFilterBar>

              <DataTable
                columns={columns}
                rows={filteredRooms}
                loading={loading}
                emptyTitle="Aucune salle trouvée"
                emptyDescription="Modifiez vos filtres ou ajoutez une nouvelle salle."
                emptyIcon={Building2}
              />
            </div>
          }
        />
      ) : (
        <>
          <PageHeader
            title="Gestion des salles"
            subtitle={
              canEditRooms
                ? 'Créez et modifiez les salles du campus : bâtiment, niveau, capacité, équipements, entité et statut.'
                : 'Consultez le référentiel des salles du campus (lecture seule).'
            }
            actions={
              canEditRooms ? (
                <Button type="button" variant="primary" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Nouvelle salle
                </Button>
              ) : null
            }
          />

          <SearchFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Rechercher par code, bâtiment, type ou entité..."
            hasActiveFilters={Boolean(search.trim() || buildingFilter || statusFilter)}
            onReset={() => {
              setSearch('')
              setBuildingFilter('')
              setStatusFilter('')
            }}
          >
            <SelectInput
              aria-label="Filtrer par bâtiment"
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
              className="w-full sm:w-52"
            >
              <option value="">Tous les bâtiments</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </SelectInput>

            <SelectInput
              aria-label="Filtrer par statut"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full sm:w-44"
            >
              <option value="">Tous les statuts</option>
              <option value="disponible">Disponible</option>
              <option value="maintenance">En maintenance</option>
            </SelectInput>
          </SearchFilterBar>

          {feedback && (
            <div
              role="status"
              className="rounded border border-[var(--color-status-success-border)] bg-[var(--color-status-success-bg)] px-4 py-2.5 text-xs font-medium text-[var(--color-status-success-text)]"
            >
              {feedback}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-4 py-3 text-xs text-[var(--color-status-danger-text)]"
            >
              <span>{error}</span>
              <Button variant="secondary" size="sm" onClick={loadData}>
                Réessayer
              </Button>
            </div>
          )}

          <DataTable
            columns={columns}
            rows={filteredRooms}
            loading={loading}
            emptyTitle="Aucune salle trouvée"
            emptyDescription="Modifiez vos filtres ou ajoutez une nouvelle salle."
            emptyIcon={Building2}
          />
        </>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRoom ? `Modifier la salle ${editingRoom.code}` : 'Créer une salle'}
        subtitle="Renseignez les caractéristiques physiques et l’affectation de la salle."
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-left text-xs">
          {formError && (
            <div
              role="alert"
              className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2 text-[var(--color-status-danger-text)]"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Code de la salle" htmlFor="room-code" required>
              <TextInput
                id="room-code"
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                placeholder="Ex. : A105"
                required
              />
            </FormField>

            <FormField label="Bâtiment" htmlFor="room-building" required>
              <SelectInput
                id="room-building"
                value={form.building_id}
                onChange={(e) => setForm((p) => ({ ...p, building_id: e.target.value }))}
                required
              >
                <option value="">Sélectionner...</option>
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Niveau" htmlFor="room-level" required>
              <TextInput
                id="room-level"
                type="number"
                value={form.level}
                onChange={(e) => setForm((p) => ({ ...p, level: e.target.value }))}
                required
              />
            </FormField>

            <FormField label="Type de salle" htmlFor="room-type" required>
              <SelectInput
                id="room-type"
                value={form.type}
                onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                required
              >
                {ROOM_TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Capacité nominale" htmlFor="room-cap-nom" required>
              <TextInput
                id="room-cap-nom"
                type="number"
                min={1}
                value={form.capacity_nominal}
                onChange={(e) =>
                  setForm((p) => ({ ...p, capacity_nominal: e.target.value }))
                }
                required
              />
            </FormField>

            <FormField label="Capacité maximale" htmlFor="room-cap-max" required>
              <TextInput
                id="room-cap-max"
                type="number"
                min={1}
                value={form.capacity_max}
                onChange={(e) =>
                  setForm((p) => ({ ...p, capacity_max: e.target.value }))
                }
                required
              />
            </FormField>

            <FormField label="Entité / Département" htmlFor="room-entity">
              <SelectInput
                id="room-entity"
                value={form.entity_id}
                onChange={(e) => setForm((p) => ({ ...p, entity_id: e.target.value }))}
              >
                <option value="">Non affectée</option>
                {entities.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Statut" htmlFor="room-status" required>
              <SelectInput
                id="room-status"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                required
              >
                <option value="disponible">Disponible</option>
                <option value="maintenance">En maintenance</option>
              </SelectInput>
            </FormField>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-xs font-medium text-[var(--color-text-primary)]">
              Équipements
            </legend>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {EQUIPMENT_OPTIONS_LIST.map((eq) => (
                <label
                  key={eq.value}
                  className="flex cursor-pointer items-center gap-2 rounded border border-[var(--color-border)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
                >
                  <input
                    type="checkbox"
                    checked={form.equipment.includes(eq.value)}
                    onChange={() => toggleEquipment(eq.value)}
                    className="accent-[var(--color-primary)]"
                  />
                  <span>{eq.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-3">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Enregistrement...' : editingRoom ? 'Enregistrer' : 'Créer la salle'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
