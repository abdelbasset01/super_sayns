import { useMemo, useState } from 'react'
import { AlertTriangle, Eye, Plus, Wrench } from 'lucide-react'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import {
  FormField,
  SelectInput,
  TextareaInput,
  TextInput,
} from '../components/ui/FormField'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import Pagination from '../components/ui/Pagination'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import {
  INITIAL_TICKETS,
  MAINTENANCE_STATUSES,
  URGENCY_META,
} from '../data/mockMaintenance'
import { INITIAL_ROOMS } from '../data/mockRooms'

const STATUS_TONE = {
  Signalé: 'warning',
  Qualifié: 'navy',
  Planifié: 'accent',
  'En cours': 'danger',
  'En attente de validation': 'warning',
  Clôturé: 'success',
}

const PROGRESS_BY_STATUS = {
  Signalé: 15,
  Qualifié: 30,
  Planifié: 50,
  'En cours': 70,
  'En attente de validation': 90,
  Clôturé: 100,
}

const PAGE_SIZE = 6

export default function MaintenancePage() {
  const [tickets, setTickets] = useState(INITIAL_TICKETS)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [urgencyFilter, setUrgencyFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedTicket, setSelectedTicket] = useState(null)
  const [reportOpen, setReportOpen] = useState(false)

  const [reportForm, setReportForm] = useState({
    roomCode: INITIAL_ROOMS[0].code,
    title: '',
    description: '',
    urgency: 'Normale',
    reporter: 'Pr. Karim Mansouri',
  })
  const [reportError, setReportError] = useState('')

  const filteredTickets = useMemo(() => {
    const query = search.trim().toLowerCase()
    return tickets.filter((ticket) => {
      const matchesSearch =
        !query ||
        ticket.id.toLowerCase().includes(query) ||
        ticket.roomCode.toLowerCase().includes(query) ||
        ticket.title.toLowerCase().includes(query) ||
        ticket.technician.toLowerCase().includes(query) ||
        ticket.provider.toLowerCase().includes(query)
      const matchesStatus =
        statusFilter === 'all' || ticket.status === statusFilter
      const matchesUrgency =
        urgencyFilter === 'all' || ticket.urgency === urgencyFilter
      return matchesSearch && matchesStatus && matchesUrgency
    })
  }, [tickets, search, statusFilter, urgencyFilter])

  const totalPages = Math.max(1, Math.ceil(filteredTickets.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedTickets = filteredTickets.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const hasActiveFilters =
    Boolean(search.trim()) || statusFilter !== 'all' || urgencyFilter !== 'all'

  const handleReset = () => {
    setSearch('')
    setStatusFilter('all')
    setUrgencyFilter('all')
    setCurrentPage(1)
  }

  const handleCreateTicket = (event) => {
    event.preventDefault()
    if (!reportForm.title.trim() || !reportForm.description.trim()) {
      setReportError('Veuillez renseigner l’intitulé et la description de la panne.')
      return
    }
    const room = INITIAL_ROOMS.find((r) => r.code === reportForm.roomCode)
    const newTicket = {
      id: `MNT-2026-${42 + tickets.length}`,
      roomCode: reportForm.roomCode,
      roomName: room ? room.name : reportForm.roomCode,
      building: room ? room.building : 'Campus',
      title: reportForm.title.trim(),
      description: reportForm.description.trim(),
      urgency: reportForm.urgency,
      status: 'Signalé',
      progress: 15,
      reporter: reportForm.reporter.trim() || 'Agent campus',
      reportedAt: 'À l’instant',
      technician: 'Non assigné',
      provider: 'À affecter',
      plannedDate: 'À planifier',
      impactedBookingsCount: 0,
    }
    setTickets((prev) => [newTicket, ...prev])
    setReportOpen(false)
    setReportError('')
    setReportForm((prev) => ({ ...prev, title: '', description: '' }))
  }

  const handleStatusChange = (ticketId, nextStatus) => {
    const nextProgress = PROGRESS_BY_STATUS[nextStatus] ?? 50
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? { ...t, status: nextStatus, progress: nextProgress }
          : t,
      ),
    )
    setSelectedTicket((prev) =>
      prev && prev.id === ticketId
        ? { ...prev, status: nextStatus, progress: nextProgress }
        : prev,
    )
  }

  const columns = [
    {
      key: 'id',
      label: 'N° Ticket',
      render: (ticket) => (
        <span className="font-mono font-semibold text-[var(--color-navy)]">
          {ticket.id}
        </span>
      ),
    },
    {
      key: 'roomCode',
      label: 'Salle',
      render: (ticket) => (
        <div>
          <span className="font-mono font-semibold text-[var(--color-text-primary)]">
            {ticket.roomCode}
          </span>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {ticket.building}
          </p>
        </div>
      ),
    },
    {
      key: 'title',
      label: 'Incident signalé',
      render: (ticket) => (
        <div className="max-w-[260px]">
          <p className="truncate font-medium text-[var(--color-text-primary)]">
            {ticket.title}
          </p>
          {ticket.impactedBookingsCount > 0 && (
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-warning)]">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {ticket.impactedBookingsCount} créneau
              {ticket.impactedBookingsCount > 1 ? 'x' : ''} impacté
              {ticket.impactedBookingsCount > 1 ? 's' : ''}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'urgency',
      label: 'Urgence',
      render: (ticket) => (
        <StatusBadge
          label={ticket.urgency}
          tone={URGENCY_META[ticket.urgency]?.tone || 'neutral'}
        />
      ),
    },
    {
      key: 'status',
      label: 'Statut',
      render: (ticket) => (
        <StatusBadge
          label={ticket.status}
          tone={STATUS_TONE[ticket.status] || 'neutral'}
          dot
        />
      ),
    },
    {
      key: 'technician',
      label: 'Technicien / Prestataire',
      render: (ticket) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {ticket.technician}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {ticket.provider}
          </p>
        </div>
      ),
    },
    {
      key: 'plannedDate',
      label: 'Intervention',
      render: (ticket) => (
        <span className="whitespace-nowrap text-[var(--color-text-secondary)]">
          {ticket.plannedDate}
        </span>
      ),
    },
    {
      key: 'progress',
      label: 'Progression',
      render: (ticket) => (
        <div className="w-24 space-y-1">
          <div className="flex justify-between text-[11px] tabular-nums">
            <span className="font-medium text-[var(--color-text-primary)]">
              {ticket.progress} %
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[var(--color-neutral-bg)]">
            <div
              className="h-full bg-[var(--color-accent)] transition-all"
              style={{ width: `${ticket.progress}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (ticket) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            setSelectedTicket(ticket)
          }}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Suivi
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Maintenance et interventions techniques"
        subtitle="Suivi des pannes déclarées, techniciens assignés et impact sur les locaux."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setReportError('')
              setReportOpen(true)
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Signaler une panne
          </Button>
        }
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val)
          setCurrentPage(1)
        }}
        searchPlaceholder="Rechercher par ticket, salle, panne, technicien ou prestataire..."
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
              ...MAINTENANCE_STATUSES.map((s) => ({ value: s, label: s })),
            ],
          },
          {
            id: 'urgency',
            label: 'Filtrer par urgence',
            value: urgencyFilter,
            onChange: (val) => {
              setUrgencyFilter(val)
              setCurrentPage(1)
            },
            options: [
              { value: 'all', label: 'Toutes les urgences' },
              ...Object.keys(URGENCY_META).map((u) => ({ value: u, label: u })),
            ],
          },
        ]}
      />

      <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
        <div className="[&>div]:rounded-none [&>div]:border-0">
          <DataTable
            columns={columns}
            rows={paginatedTickets}
            minWidthClass="min-w-[960px]"
            emptyTitle="Aucun ticket de maintenance"
            emptyDescription="Aucun incident ne correspond aux critères sélectionnés."
            onResetFilters={handleReset}
            onRowClick={(ticket) => setSelectedTicket(ticket)}
          />
        </div>
        <Pagination
          currentPage={safePage}
          totalItems={filteredTickets.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
        />
      </div>

      {/* Détail et progression du ticket */}
      <Modal
        isOpen={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={
          selectedTicket
            ? `${selectedTicket.id} — ${selectedTicket.roomCode}`
            : ''
        }
        subtitle={
          selectedTicket
            ? `${selectedTicket.roomName} • ${selectedTicket.building}`
            : ''
        }
      >
        {selectedTicket && (
          <div className="space-y-4 text-xs">
            <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[var(--color-text-primary)]">
                  {selectedTicket.title}
                </span>
                <StatusBadge
                  label={selectedTicket.urgency}
                  tone={URGENCY_META[selectedTicket.urgency]?.tone || 'neutral'}
                />
              </div>
              <p className="mt-2 leading-relaxed text-[var(--color-text-secondary)]">
                {selectedTicket.description}
              </p>
              <p className="mt-2 text-[11px] text-[var(--color-text-muted)]">
                Déclaré par {selectedTicket.reporter} • {selectedTicket.reportedAt}
              </p>
            </div>

            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <dt className="text-[var(--color-text-muted)]">Technicien</dt>
                <dd className="mt-0.5 font-semibold text-[var(--color-text-primary)]">
                  {selectedTicket.technician}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <dt className="text-[var(--color-text-muted)]">Prestataire</dt>
                <dd className="mt-0.5 font-semibold text-[var(--color-text-primary)]">
                  {selectedTicket.provider}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <dt className="text-[var(--color-text-muted)]">Intervention</dt>
                <dd className="mt-0.5 font-semibold text-[var(--color-text-primary)]">
                  {selectedTicket.plannedDate}
                </dd>
              </div>
            </dl>

            <div className="border-t border-[var(--color-border)] pt-3">
              <p className="flex items-center gap-1.5 font-medium text-[var(--color-text-primary)]">
                <Wrench
                  className="h-3.5 w-3.5 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
                Mettre à jour l’avancement (simulation locale)
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {MAINTENANCE_STATUSES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => handleStatusChange(selectedTicket.id, status)}
                    className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      selectedTicket.status === status
                        ? 'border-[var(--color-navy)] bg-[var(--color-navy)] text-white'
                        : 'border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Signaler une panne */}
      <Modal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Signaler une panne ou dégradation"
        subtitle="Création d’un ticket dans le registre local de démonstration."
      >
        <form onSubmit={handleCreateTicket} className="space-y-3.5 text-xs">
          {reportError && (
            <p className="rounded-md border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-2.5 text-[var(--color-danger)]">
              {reportError}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Salle concernée" htmlFor="mnt-room" required>
              <SelectInput
                id="mnt-room"
                value={reportForm.roomCode}
                onChange={(e) =>
                  setReportForm((prev) => ({ ...prev, roomCode: e.target.value }))
                }
              >
                {INITIAL_ROOMS.map((room) => (
                  <option key={room.id} value={room.code}>
                    {room.code} — {room.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Niveau d’urgence" htmlFor="mnt-urgency" required>
              <SelectInput
                id="mnt-urgency"
                value={reportForm.urgency}
                onChange={(e) =>
                  setReportForm((prev) => ({ ...prev, urgency: e.target.value }))
                }
              >
                {Object.keys(URGENCY_META).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          </div>

          <FormField label="Intitulé de l’incident" htmlFor="mnt-title" required>
            <TextInput
              id="mnt-title"
              value={reportForm.title}
              onChange={(e) =>
                setReportForm((prev) => ({ ...prev, title: e.target.value }))
              }
              placeholder="Ex. : Vidéoprojecteur hors service"
            />
          </FormField>

          <FormField label="Description détaillée" htmlFor="mnt-desc" required>
            <TextareaInput
              id="mnt-desc"
              rows={3}
              value={reportForm.description}
              onChange={(e) =>
                setReportForm((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              placeholder="Précisez la nature du dysfonctionnement..."
            />
          </FormField>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-3">
            <Button variant="secondary" onClick={() => setReportOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary">
              Créer le ticket
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
