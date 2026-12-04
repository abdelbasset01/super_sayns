import { useMemo, useState } from 'react'
import { AlertCircle, Plus } from 'lucide-react'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import {
  FormField,
  SelectInput,
  TextInput,
} from '../components/ui/FormField'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import Pagination from '../components/ui/Pagination'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import { INITIAL_ROOMS } from '../data/mockRooms'
import { INITIAL_BOOKINGS, PRIORITY_LEVELS } from '../data/mockSchedule'

const PAGE_SIZE = 8

export default function BookingsPage() {
  const [bookings, setBookings] = useState(INITIAL_BOOKINGS)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [usageFilter, setUsageFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [isModalOpen, setIsModalOpen] = useState(false)

  const [formState, setFormState] = useState({
    roomCode: INITIAL_ROOMS[1].code,
    date: 'Aujourd’hui',
    startTime: '14:00',
    endTime: '16:00',
    usageType: 'Réunion',
    headcount: 20,
    requester: 'Pr. Karim Mansouri',
    purpose: '',
  })
  const [formError, setFormError] = useState('')

  const filteredBookings = useMemo(() => {
    const query = search.trim().toLowerCase()
    return bookings.filter((b) => {
      const matchesSearch =
        !query ||
        b.id.toLowerCase().includes(query) ||
        b.roomCode.toLowerCase().includes(query) ||
        b.purpose.toLowerCase().includes(query) ||
        b.requester.toLowerCase().includes(query)
      const matchesStatus = statusFilter === 'all' || b.status === statusFilter
      const matchesUsage = usageFilter === 'all' || b.usageType === usageFilter
      return matchesSearch && matchesStatus && matchesUsage
    })
  }, [bookings, search, statusFilter, usageFilter])

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedBookings = filteredBookings.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const hasActiveFilters =
    Boolean(search.trim()) || statusFilter !== 'all' || usageFilter !== 'all'

  const handleReset = () => {
    setSearch('')
    setStatusFilter('all')
    setUsageFilter('all')
    setCurrentPage(1)
  }

  const handleCreateBooking = (event) => {
    event.preventDefault()
    const room = INITIAL_ROOMS.find((r) => r.code === formState.roomCode)
    if (!room) {
      setFormError('Salle sélectionnée introuvable.')
      return
    }
    if (room.status === 'maintenance') {
      setFormError(
        `La salle ${room.code} est actuellement en maintenance et ne peut pas être réservée.`,
      )
      return
    }
    if (Number(formState.headcount) > room.maxCapacity) {
      setFormError(
        `Effectif (${formState.headcount}) supérieur à la capacité maximale de ${room.code} (${room.maxCapacity} places).`,
      )
      return
    }
    if (!formState.purpose.trim()) {
      setFormError('Veuillez renseigner l’objet de la réservation.')
      return
    }
    if (formState.startTime >= formState.endTime) {
      setFormError('L’heure de fin doit être postérieure à l’heure de début.')
      return
    }

    const priorityMap = {
      'Cours régulier': 1,
      Examen: 2,
      Événement: 3,
      Réunion: 4,
      'Usage libre': 5,
    }

    const newBooking = {
      id: `RES-2026-${107 + bookings.length}`,
      roomCode: room.code,
      roomName: room.name,
      building: room.building,
      date: formState.date,
      startTime: formState.startTime,
      endTime: formState.endTime,
      purpose: formState.purpose.trim(),
      usageType: formState.usageType,
      priority: priorityMap[formState.usageType] || 4,
      headcount: Number(formState.headcount),
      requester: formState.requester.trim() || 'Utilisateur démo',
      source: 'UI',
      status: 'Confirmée',
    }

    setBookings((prev) => [newBooking, ...prev])
    setIsModalOpen(false)
    setFormError('')
    setFormState((prev) => ({ ...prev, purpose: '' }))
  }

  const columns = [
    {
      key: 'id',
      label: 'Référence',
      render: (b) => (
        <span className="font-mono font-semibold text-[var(--color-navy)]">
          {b.id}
        </span>
      ),
    },
    {
      key: 'roomCode',
      label: 'Salle',
      render: (b) => (
        <div>
          <p className="font-mono font-semibold text-[var(--color-text-primary)]">
            {b.roomCode}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {b.building}
          </p>
        </div>
      ),
    },
    {
      key: 'datetime',
      label: 'Date & horaire',
      render: (b) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-[var(--color-text-primary)]">
            {b.date}
          </p>
          <p className="tabular-nums text-[11px] text-[var(--color-text-secondary)]">
            {b.startTime}–{b.endTime}
          </p>
        </div>
      ),
    },
    {
      key: 'purpose',
      label: 'Objet & demandeur',
      render: (b) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {b.purpose}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {b.requester} • {b.headcount} pers.
          </p>
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Usage (Priorité)',
      render: (b) => (
        <StatusBadge
          label={`${b.usageType} (P${b.priority})`}
          tone={b.priority <= 2 ? 'navy' : 'neutral'}
        />
      ),
    },
    {
      key: 'source',
      label: 'Canal',
      render: (b) => (
        <span className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--color-text-primary)]">
          {b.source}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Statut',
      render: (b) => (
        <StatusBadge
          label={b.status}
          tone={b.status === 'Confirmée' ? 'success' : 'warning'}
          dot
        />
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Registre des réservations"
        subtitle="Suivi des occupations multi-canaux (UI, R2, R6) et hiérarchie de priorité."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setFormError('')
              setIsModalOpen(true)
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nouvelle réservation
          </Button>
        }
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val)
          setCurrentPage(1)
        }}
        searchPlaceholder="Rechercher par référence, salle, objet ou demandeur..."
        hasActiveFilters={hasActiveFilters}
        onReset={handleReset}
        filters={[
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
              { value: 'Confirmée', label: 'Confirmée' },
              { value: 'En attente', label: 'En attente' },
            ],
          },
          {
            id: 'usage',
            label: 'Filtrer par type d’usage',
            value: usageFilter,
            onChange: (val) => {
              setUsageFilter(val)
              setCurrentPage(1)
            },
            options: [
              { value: 'all', label: 'Tous les usages' },
              { value: 'Cours régulier', label: 'Cours régulier' },
              { value: 'Examen', label: 'Examen' },
              { value: 'Événement', label: 'Événement' },
              { value: 'Réunion', label: 'Réunion' },
              { value: 'Usage libre', label: 'Usage libre' },
            ],
          },
        ]}
      />

      <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
        <div className="[&>div]:rounded-none [&>div]:border-0">
          <DataTable
            columns={columns}
            rows={paginatedBookings}
            minWidthClass="min-w-[820px]"
            emptyTitle="Aucune réservation trouvée"
            emptyDescription="Aucune réservation ne correspond aux critères sélectionnés."
            onResetFilters={handleReset}
          />
        </div>
        <Pagination
          currentPage={safePage}
          totalItems={filteredBookings.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
        />
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Nouvelle réservation (simulation locale)"
        subtitle={`Ordre de priorité : ${PRIORITY_LEVELS.join(' • ')}`}
      >
        <form onSubmit={handleCreateBooking} className="space-y-3.5 text-xs">
          {formError && (
            <div className="flex items-start gap-2 rounded-md border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-[var(--color-danger)]">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Salle" htmlFor="bk-room" required>
              <SelectInput
                id="bk-room"
                value={formState.roomCode}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, roomCode: e.target.value }))
                }
              >
                {INITIAL_ROOMS.map((room) => (
                  <option key={room.id} value={room.code}>
                    {room.code} — {room.name} ({room.maxCapacity} max
                    {room.status === 'maintenance' ? ' • Maintenance' : ''})
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Type d’usage" htmlFor="bk-usage" required>
              <SelectInput
                id="bk-usage"
                value={formState.usageType}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    usageType: e.target.value,
                  }))
                }
              >
                <option value="Cours régulier">Cours régulier (P1)</option>
                <option value="Examen">Examen (P2)</option>
                <option value="Événement">Événement (P3)</option>
                <option value="Réunion">Réunion (P4)</option>
                <option value="Usage libre">Usage libre (P5)</option>
              </SelectInput>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="Date" htmlFor="bk-date" required>
              <SelectInput
                id="bk-date"
                value={formState.date}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, date: e.target.value }))
                }
              >
                <option value="Aujourd’hui">Aujourd’hui</option>
                <option value="Demain">Demain</option>
                <option value="Vendredi 11 Déc">Vendredi 11 Déc</option>
              </SelectInput>
            </FormField>

            <FormField label="Début" htmlFor="bk-start" required>
              <TextInput
                id="bk-start"
                type="time"
                value={formState.startTime}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    startTime: e.target.value,
                  }))
                }
              />
            </FormField>

            <FormField label="Fin" htmlFor="bk-end" required>
              <TextInput
                id="bk-end"
                type="time"
                value={formState.endTime}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, endTime: e.target.value }))
                }
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Effectif prévu" htmlFor="bk-headcount" required>
              <TextInput
                id="bk-headcount"
                type="number"
                min={1}
                value={formState.headcount}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    headcount: e.target.value,
                  }))
                }
              />
            </FormField>

            <FormField label="Demandeur" htmlFor="bk-requester" required>
              <TextInput
                id="bk-requester"
                value={formState.requester}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    requester: e.target.value,
                  }))
                }
              />
            </FormField>
          </div>

          <FormField
            label="Objet de la réservation"
            htmlFor="bk-purpose"
            required
          >
            <TextInput
              id="bk-purpose"
              value={formState.purpose}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, purpose: e.target.value }))
              }
              placeholder="Ex. : Réunion de coordination pédagogique"
            />
          </FormField>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-3">
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary">
              Enregistrer (maquette)
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
