import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Eye, Plus, Wrench } from 'lucide-react'
import {
  PhotoLightbox,
  SignedTicketThumbnail,
} from '../components/breakdown/PhotoLightbox'
import TicketDetailDrawer from '../components/breakdown/TicketDetailDrawer'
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
import { useAuth } from '../context/AuthContext'
import {
  INITIAL_TICKETS,
  MAINTENANCE_STATUSES,
} from '../data/mockMaintenance'
import { INITIAL_ROOMS } from '../data/mockRooms'
import {
  getAtsBreakdownDetail,
  getAtsBreakdowns,
  getMaintenanceCategories,
  supabase,
} from '../lib/api'
import { ROLE_LABELS } from '../lib/roleRoutes'
import {
  CATEGORY_META,
  URGENCY_RESPONSE_LABEL,
  computeDueAt,
  dueState,
  formatDueAt,
  isGlassHazardCategory,
  previewTicketPriority,
  sortTicketsByPriority,
  urgencyLabel,
  urgencyTone,
} from '../lib/ticketPriority'

const STATUS_TONE = {
  Signalé: 'warning',
  Qualifié: 'navy',
  Planifié: 'accent',
  'En cours': 'danger',
  'En attente de validation': 'warning',
  Résolu: 'success',
  Clôturé: 'success',
}

const DB_STATUS_META = {
  signale: { label: 'Signalé', tone: 'warning' },
  planifie: { label: 'Planifié', tone: 'accent' },
  en_cours: { label: 'En cours', tone: 'danger' },
  resolu: { label: 'Résolu', tone: 'success' },
  clos: { label: 'Clôturé', tone: 'success' },
}

function DueBadge({ value, status }) {
  if (!value) return <span className="text-[11px] text-[var(--color-text-muted)]">—</span>
  const state = dueState(value, undefined, status)
  const toneClass =
    state === 'overdue'
      ? 'font-semibold text-[var(--color-status-danger-text)]'
      : state === 'soon'
        ? 'font-semibold text-[var(--color-status-warning-text)]'
        : 'text-[var(--color-text-secondary)]'
  return (
    <span className={`whitespace-nowrap tabular-nums ${toneClass}`}>
      {state === 'overdue' ? 'En retard · ' : ''}
      {formatDueAt(value)}
    </span>
  )
}

const PROGRESS_BY_STATUS = {
  Signalé: 15,
  Qualifié: 30,
  Planifié: 50,
  'En cours': 70,
  'En attente de validation': 90,
  Clôturé: 100,
}

const PAGE_SIZE = 8

function formatDateTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function AtsLiveMaintenanceView() {
  const { user } = useAuth()
  const isAts = user?.role === 'ats'
  const specializations = user?.specializations || []

  const [allCategories, setAllCategories] = useState([])
  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [currentPage, setCurrentPage] = useState(1)

  // Filters
  const [locationSearch, setLocationSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [assignedFilter, setAssignedFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  // Detail & Lightbox
  const [selectedDetail, setSelectedDetail] = useState(null)
  const [detailError, setDetailError] = useState('')
  const [lightboxSrc, setLightboxSrc] = useState('')

  useEffect(() => {
    if (isAts && specializations.length > 0) return undefined
    let active = true
    getMaintenanceCategories()
      .then((cats) => {
        if (active) setAllCategories(cats)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isAts, specializations.length])

  const filterCategories =
    isAts && specializations.length > 0 ? specializations : allCategories

  const loadBreakdowns = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const fromIso = dateFrom
        ? new Date(`${dateFrom}T00:00:00`).toISOString()
        : null
      const toIso = dateTo
        ? new Date(`${dateTo}T23:59:59.999`).toISOString()
        : null
      const rows = await getAtsBreakdowns({
        categoryId: categoryFilter === 'all' ? null : Number(categoryFilter),
        status: statusFilter === 'all' ? null : statusFilter,
        from: fromIso,
        to: toIso,
        assigned: assignedFilter,
        location: locationSearch.trim() || null,
      })
      setTickets(sortTicketsByPriority(rows))
    } catch (err) {
      setLoadError(
        err.message || 'Impossible de charger les pannes de votre périmètre.',
      )
    } finally {
      setLoading(false)
    }
  }, [
    categoryFilter,
    statusFilter,
    assignedFilter,
    dateFrom,
    dateTo,
    locationSearch,
  ])

  useEffect(() => {
    loadBreakdowns()
  }, [loadBreakdowns])

  const totalPages = Math.max(1, Math.ceil(tickets.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedTickets = tickets.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const hasActiveFilters =
    Boolean(locationSearch.trim()) ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    assignedFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo)

  const handleReset = () => {
    setLocationSearch('')
    setCategoryFilter('all')
    setStatusFilter('all')
    setAssignedFilter('all')
    setDateFrom('')
    setDateTo('')
    setCurrentPage(1)
  }

  const handleOpenDetail = async (ticket) => {
    setDetailError('')
    const detail = await getAtsBreakdownDetail(ticket.ticket_id)
    if (!detail) {
      setDetailError('Signalement introuvable ou hors de votre périmètre (404).')
      return
    }
    setSelectedDetail(detail)
  }

  const columns = [
    {
      key: 'ticket_number',
      label: 'Ticket & Catégorie',
      render: (ticket) => (
        <div>
          <span className="font-mono font-semibold text-[var(--color-navy)]">
            {ticket.ticket_number}
          </span>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
            {ticket.category_name_fr}
          </p>
        </div>
      ),
    },
    {
      key: 'reporter_name',
      label: 'Déclaré par',
      render: (ticket) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {ticket.reporter_name}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {ROLE_LABELS[ticket.reporter_role] || ticket.reporter_role}
          </p>
        </div>
      ),
    },
    {
      key: 'created_at',
      label: 'Date & heure',
      render: (ticket) => (
        <span className="whitespace-nowrap tabular-nums text-[var(--color-text-secondary)]">
          {formatDateTime(ticket.created_at)}
        </span>
      ),
    },
    {
      key: 'priority_rank',
      label: 'Priorité / Échéance',
      render: (ticket) => (
        <div>
          <span className="font-semibold tabular-nums text-[var(--color-text-primary)]">
            n° {ticket.priority_rank ?? '—'}
          </span>
          <p className="mt-0.5">
            <DueBadge value={ticket.due_at} status={ticket.status} />
          </p>
        </div>
      ),
    },
    {
      key: 'room_code',
      label: 'Localisation',
      render: (ticket) => (
        <div>
          <span className="font-mono font-semibold text-[var(--color-text-primary)]">
            {ticket.room_code}
          </span>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {ticket.building_name} •{' '}
            {ticket.room_level === 0 ? 'RDC' : `Étage ${ticket.room_level}`}
          </p>
        </div>
      ),
    },
    {
      key: 'photo',
      label: 'Photo',
      render: (ticket) => {
        const photos = ticket.photo_paths || []
        if (photos.length === 0) {
          return (
            <span className="text-[11px] text-[var(--color-text-muted)]">
              Aucune
            </span>
          )
        }
        return (
          <div className="flex items-center gap-1.5">
            <SignedTicketThumbnail
              ticketId={ticket.ticket_id}
              photoPath={photos[0]}
              alt={`Photo ${ticket.ticket_number}`}
              className="h-10 w-14"
              onOpen={(src) => setLightboxSrc(src)}
            />
            {photos.length > 1 && (
              <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                +{photos.length - 1}
              </span>
            )}
          </div>
        )
      },
    },
    {
      key: 'assigned_fixer_name',
      label: 'Intervenant & Planification',
      render: (ticket) => (
        <div>
          {ticket.assigned_fixer_name ? (
            <p className="font-medium text-[var(--color-text-primary)]">
              {ticket.assigned_fixer_name}
            </p>
          ) : (
            <p className="text-[11px] font-medium text-[var(--color-status-warning-text)]">
              Non assigné
            </p>
          )}
          {ticket.provider && (
            <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
              {ticket.provider}
              {ticket.quote != null
                ? ` · ${Number(ticket.quote).toLocaleString('fr-FR')} DA`
                : ''}
            </p>
          )}
          {ticket.planned_start && (
            <p className="text-[11px] tabular-nums text-[var(--color-text-muted)]">
              {formatDateTime(ticket.planned_start)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Statut & Urgence',
      render: (ticket) => {
        const st = DB_STATUS_META[ticket.status] || {
          label: ticket.status,
          tone: 'neutral',
        }
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge label={st.label} tone={st.tone} dot />
              <StatusBadge
                label={urgencyLabel(ticket.urgency)}
                tone={urgencyTone(ticket.urgency)}
              />
            </div>
            <p className="text-[11px] tabular-nums text-[var(--color-text-secondary)]">
              Avancement : {ticket.progress ?? 0} %
            </p>
          </div>
        )
      },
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
            handleOpenDetail(ticket)
          }}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Détails
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pannes & Maintenance"
        subtitle={
          isAts
            ? 'Signalements filtrés automatiquement selon vos spécialités ATS et classés par priorité.'
            : 'Vue administrateur : suivi des pannes classées par priorité et gestion des urgences.'
        }
      />

      {/* Spécialités actives de l'agent ATS */}
      {isAts && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-3.5 py-2.5 text-xs">
          <span className="font-medium text-[var(--color-text-secondary)]">
            Vos spécialités :
          </span>
          {specializations.length === 0 ? (
            <span className="text-[var(--color-text-primary)]">
              Toutes catégories (ATS généraliste)
            </span>
          ) : (
            specializations.map((spec) => (
              <StatusBadge key={spec.id} label={spec.name_fr} tone="navy" />
            ))
          )}
        </div>
      )}

      {/* Barre de recherche & filtres */}
      <div className="space-y-2.5">
        <SearchFilterBar
          searchValue={locationSearch}
          onSearchChange={(val) => {
            setLocationSearch(val)
            setCurrentPage(1)
          }}
          searchPlaceholder="Rechercher par localisation (salle ou bâtiment)..."
          hasActiveFilters={hasActiveFilters}
          onReset={handleReset}
          filters={[
            {
              id: 'category',
              label: 'Filtrer par catégorie',
              value: categoryFilter,
              onChange: (val) => {
                setCategoryFilter(val)
                setCurrentPage(1)
              },
              options: [
                {
                  value: 'all',
                  label: isAts
                    ? 'Toutes mes catégories'
                    : 'Toutes les catégories',
                },
                ...filterCategories.map((c) => ({
                  value: String(c.id),
                  label: c.name_fr,
                })),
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
                ...Object.entries(DB_STATUS_META).map(([val, meta]) => ({
                  value: val,
                  label: meta.label,
                })),
              ],
            },
            {
              id: 'assigned',
              label: 'Filtrer par affectation',
              value: assignedFilter,
              onChange: (val) => {
                setAssignedFilter(val)
                setCurrentPage(1)
              },
              options: [
                { value: 'all', label: 'Tous (assignés / non assignés)' },
                { value: 'assigned', label: 'Assignés' },
                { value: 'unassigned', label: 'Non assignés' },
              ],
            },
          ]}
        />

        {/* Filtre plage de dates */}
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs">
          <span className="font-medium text-[var(--color-text-secondary)]">
            Période :
          </span>
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--color-text-muted)]">Du</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value)
                setCurrentPage(1)
              }}
              className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--color-text-muted)]">Au</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value)
                setCurrentPage(1)
              }}
              className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
            />
          </label>
        </div>
      </div>

      {(loadError || detailError) && (
        <div
          role="alert"
          className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2 text-xs text-[var(--color-status-danger-text)]"
        >
          {loadError || detailError}
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-6 text-center text-xs text-[var(--color-text-secondary)]">
          Chargement des signalements...
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
          <div className="[&>div]:rounded-none [&>div]:border-0">
            <DataTable
              columns={columns}
              rows={paginatedTickets}
              minWidthClass="min-w-[980px]"
              emptyTitle="Aucune panne dans votre périmètre"
              emptyDescription="Aucun signalement ne correspond aux filtres ou à vos spécialités ATS."
              onResetFilters={hasActiveFilters ? handleReset : undefined}
              onRowClick={handleOpenDetail}
            />
          </div>
          <Pagination
            currentPage={safePage}
            totalItems={tickets.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <TicketDetailDrawer
        ticket={selectedDetail}
        onClose={() => setSelectedDetail(null)}
        onUrgencyUpdated={(ticketId, data) => {
          const patch = {
            urgency: data.urgency_code || data.urgency,
            priority_rank: data.priority_rank,
            due_at: data.due_at,
          }
          setTickets((prev) =>
            sortTicketsByPriority(
              prev.map((item) =>
                item.ticket_id === ticketId ? { ...item, ...patch } : item,
              ),
            ),
          )
          setSelectedDetail((prev) =>
            prev && (prev.ticket_id || prev.id) === ticketId
              ? { ...prev, ...patch }
              : prev,
          )
        }}
        onInterventionPlanned={async (ticketId, data) => {
          const patch = {
            status: data.status || 'planifie',
            provider: data.provider,
            quote: data.quote,
            planned_start: data.planned_start,
            planned_end: data.planned_end,
          }
          setTickets((prev) =>
            prev.map((item) =>
              item.ticket_id === ticketId ? { ...item, ...patch } : item,
            ),
          )
          const refreshed = await getAtsBreakdownDetail(ticketId)
          if (refreshed) {
            setSelectedDetail(refreshed)
          } else {
            setSelectedDetail((prev) =>
              prev && (prev.ticket_id || prev.id) === ticketId
                ? { ...prev, ...patch }
                : prev,
            )
          }
        }}
        onProgressUpdated={async (ticketId, data) => {
          const patch = {
            status: data.status,
            progress: data.progress,
            final_cost: data.final_cost,
          }
          setTickets((prev) =>
            prev.map((item) =>
              item.ticket_id === ticketId ? { ...item, ...patch } : item,
            ),
          )
          const refreshed = await getAtsBreakdownDetail(ticketId)
          if (refreshed) {
            setSelectedDetail(refreshed)
          } else {
            setSelectedDetail((prev) =>
              prev && (prev.ticket_id || prev.id) === ticketId
                ? { ...prev, ...patch }
                : prev,
            )
          }
        }}
      />

      <PhotoLightbox
        src={lightboxSrc}
        onClose={() => setLightboxSrc('')}
      />
    </div>
  )
}

function MockMaintenanceView() {
  const [tickets, setTickets] = useState(INITIAL_TICKETS)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedTicket, setSelectedTicket] = useState(null)
  const [reportOpen, setReportOpen] = useState(false)

  const [reportForm, setReportForm] = useState({
    roomCode: INITIAL_ROOMS[0].code,
    categoryCode: CATEGORY_META[0].code,
    safetyHazard: false,
    title: '',
    description: '',
    reporter: 'Pr. Karim Mansouri',
  })
  const [reportError, setReportError] = useState('')

  const filteredTickets = useMemo(() => {
    const query = search.trim().toLowerCase()
    const matching = tickets.filter((ticket) => {
      const matchesSearch =
        !query ||
        ticket.id.toLowerCase().includes(query) ||
        ticket.roomCode.toLowerCase().includes(query) ||
        ticket.title.toLowerCase().includes(query) ||
        ticket.technician.toLowerCase().includes(query) ||
        ticket.provider.toLowerCase().includes(query)
      const matchesStatus =
        statusFilter === 'all' || ticket.status === statusFilter
      return matchesSearch && matchesStatus
    })
    return sortTicketsByPriority(matching)
  }, [tickets, search, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredTickets.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedTickets = filteredTickets.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const hasActiveFilters =
    Boolean(search.trim()) || statusFilter !== 'all'

  const handleReset = () => {
    setSearch('')
    setStatusFilter('all')
    setCurrentPage(1)
  }

  const selectedMockCategory =
    CATEGORY_META.find((c) => c.code === reportForm.categoryCode) || null
  const mockPriorityPreview = previewTicketPriority(
    selectedMockCategory,
    reportForm.safetyHazard,
  )

  const handleCreateTicket = (event) => {
    event.preventDefault()
    if (!reportForm.title.trim() || !reportForm.description.trim()) {
      setReportError('Veuillez renseigner l’intitulé et la description de la panne.')
      return
    }
    const now = new Date()
    const room = INITIAL_ROOMS.find((r) => r.code === reportForm.roomCode)
    const computed = previewTicketPriority(
      selectedMockCategory,
      reportForm.safetyHazard,
    )
    const newTicket = {
      id: `MNT-2026-${42 + tickets.length}`,
      roomCode: reportForm.roomCode,
      roomName: room ? room.name : reportForm.roomCode,
      building: room ? room.building : 'Campus',
      categoryCode: reportForm.categoryCode,
      title: reportForm.title.trim(),
      description: reportForm.description.trim(),
      urgency: urgencyLabel(computed.urgency),
      priority_rank: computed.rank,
      due_at: computeDueAt(now, computed.targetHours).toISOString(),
      created_at: now.toISOString(),
      safety_hazard: Boolean(
        reportForm.safetyHazard && isGlassHazardCategory(selectedMockCategory),
      ),
      status: 'Signalé',
      progress: 15,
      reporter: reportForm.reporter.trim() || 'Agent campus',
      reportedAt: 'À l’instant',
      technician: 'Non assigné',
      provider: 'À affecter',
      plannedDate: 'À planifier',
      impactedBookingsCount: 0,
    }
    setTickets((prev) => sortTicketsByPriority([newTicket, ...prev]))
    setReportOpen(false)
    setReportError('')
    setReportForm((prev) => ({
      ...prev,
      title: '',
      description: '',
      safetyHazard: false,
    }))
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
      label: 'Urgence & Échéance',
      render: (ticket) => (
        <div className="space-y-1">
          <StatusBadge
            label={urgencyLabel(ticket.urgency)}
            tone={urgencyTone(ticket.urgency)}
          />
          <div>
            <DueBadge value={ticket.due_at} status={ticket.status} />
          </div>
        </div>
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
                  label={urgencyLabel(selectedTicket.urgency)}
                  tone={urgencyTone(selectedTicket.urgency)}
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
                Mettre à jour l’avancement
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
            <FormField label="Catégorie de panne" htmlFor="mnt-category" required>
              <SelectInput
                id="mnt-category"
                value={reportForm.categoryCode}
                onChange={(e) =>
                  setReportForm((prev) => ({
                    ...prev,
                    categoryCode: e.target.value,
                    safetyHazard: false,
                  }))
                }
              >
                {CATEGORY_META.map((cat) => (
                  <option key={cat.code} value={cat.code}>
                    {cat.name_fr}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          </div>

          <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[var(--color-text-secondary)]">
                Urgence calculée automatiquement :
              </span>
              <StatusBadge
                label={urgencyLabel(mockPriorityPreview.urgency)}
                tone={urgencyTone(mockPriorityPreview.urgency)}
              />
              <span className="text-[var(--color-text-muted)]">
                Priorité n° {mockPriorityPreview.rank} ·{' '}
                {URGENCY_RESPONSE_LABEL[mockPriorityPreview.urgency]}
              </span>
            </div>
            {isGlassHazardCategory(selectedMockCategory) && (
              <label className="mt-2 flex cursor-pointer items-start gap-2 text-[var(--color-text-primary)]">
                <input
                  type="checkbox"
                  checked={reportForm.safetyHazard}
                  onChange={(e) =>
                    setReportForm((prev) => ({
                      ...prev,
                      safetyHazard: e.target.checked,
                    }))
                  }
                  className="mt-0.5 accent-[var(--color-primary)]"
                />
                <span>
                  Verre cassé / danger immédiat (fait passer le signalement en
                  urgence critique)
                </span>
              </label>
            )}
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

export default function MaintenancePage() {
  if (supabase) {
    return <AtsLiveMaintenanceView />
  }
  return <MockMaintenanceView />
}
