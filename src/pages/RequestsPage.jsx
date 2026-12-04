import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Eye, XCircle } from 'lucide-react'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import { FormField, TextareaInput } from '../components/ui/FormField'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import Pagination from '../components/ui/Pagination'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import { INITIAL_REQUESTS } from '../data/mockRequests'

const STATUS_META = {
  pending: { label: 'En attente', tone: 'warning' },
  approved: { label: 'Approuvée', tone: 'success' },
  rejected: { label: 'Rejetée', tone: 'danger' },
}

const PAGE_SIZE = 6

export default function RequestsPage() {
  const [requests, setRequests] = useState(INITIAL_REQUESTS)
  const [statusTab, setStatusTab] = useState('all')
  const [search, setSearch] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedRequest, setSelectedRequest] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [formError, setFormError] = useState('')

  const counts = useMemo(
    () => ({
      all: requests.length,
      pending: requests.filter((r) => r.status === 'pending').length,
      approved: requests.filter((r) => r.status === 'approved').length,
      rejected: requests.filter((r) => r.status === 'rejected').length,
    }),
    [requests],
  )

  const filteredRequests = useMemo(() => {
    const query = search.trim().toLowerCase()
    return requests.filter((req) => {
      const matchesTab = statusTab === 'all' || req.status === statusTab
      const matchesSearch =
        !query ||
        req.id.toLowerCase().includes(query) ||
        req.professor.toLowerCase().includes(query) ||
        req.subject.toLowerCase().includes(query) ||
        req.preferredRoom.toLowerCase().includes(query) ||
        req.classGroup.toLowerCase().includes(query)
      return matchesTab && matchesSearch
    })
  }, [requests, statusTab, search])

  const totalPages = Math.max(1, Math.ceil(filteredRequests.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedRequests = filteredRequests.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const openReviewModal = (request) => {
    setSelectedRequest(request)
    setRejectReason('')
    setFormError('')
  }

  const handleDecision = (decision) => {
    if (!selectedRequest) return
    if (decision === 'rejected' && !rejectReason.trim()) {
      setFormError('Veuillez préciser un motif de refus pour l’enseignant.')
      return
    }

    const note =
      decision === 'approved'
        ? 'Approuvée localement (simulation UI Chef de Département).'
        : `Refusée (simulation UI) : ${rejectReason.trim()}`

    setRequests((prev) =>
      prev.map((item) =>
        item.id === selectedRequest.id
          ? { ...item, status: decision, decisionNote: note }
          : item,
      ),
    )
    setSelectedRequest(null)
    setRejectReason('')
    setFormError('')
  }

  const handleReset = () => {
    setStatusTab('all')
    setSearch('')
    setCurrentPage(1)
  }

  const columns = [
    {
      key: 'id',
      label: 'Référence',
      render: (req) => (
        <span className="font-mono font-semibold text-[var(--color-navy)]">
          {req.id}
        </span>
      ),
    },
    {
      key: 'type',
      label: 'Type',
      render: (req) => <StatusBadge label={req.type} tone="navy" />,
    },
    {
      key: 'professor',
      label: 'Enseignant & matière',
      render: (req) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {req.professor}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {req.subject} • {req.classGroup}
          </p>
        </div>
      ),
    },
    {
      key: 'preferredRoom',
      label: 'Salle demandée',
      render: (req) => (
        <span className="font-mono font-semibold text-[var(--color-text-primary)]">
          {req.preferredRoom}
        </span>
      ),
    },
    {
      key: 'proposed',
      label: 'Date & horaire',
      render: (req) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-[var(--color-text-primary)]">
            {req.proposedDate}
          </p>
          <p className="tabular-nums text-[11px] text-[var(--color-text-secondary)]">
            {req.proposedTime}
          </p>
        </div>
      ),
    },
    {
      key: 'submittedAt',
      label: 'Soumission',
      render: (req) => (
        <span className="whitespace-nowrap text-[var(--color-text-secondary)]">
          {req.submittedAt}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Statut',
      render: (req) => {
        const meta = STATUS_META[req.status] || STATUS_META.pending
        return <StatusBadge label={meta.label} tone={meta.tone} dot />
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (req) => (
        <Button
          variant={req.status === 'pending' ? 'primary' : 'secondary'}
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            openReviewModal(req)
          }}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          {req.status === 'pending' ? 'Examiner' : 'Détails'}
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Gestion des demandes enseignantes"
        subtitle="Instruction des séances supplémentaires et demandes de modification d’horaire."
      />

      {/* Onglets de filtrage par statut */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-border)] pb-3">
        {[
          { key: 'all', label: `Toutes (${counts.all})` },
          { key: 'pending', label: `En attente (${counts.pending})` },
          { key: 'approved', label: `Approuvées (${counts.approved})` },
          { key: 'rejected', label: `Rejetées (${counts.rejected})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setStatusTab(tab.key)
              setCurrentPage(1)
            }}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              statusTab === tab.key
                ? 'border-[var(--color-navy)] bg-[var(--color-navy)] text-white'
                : 'border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <SearchFilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val)
          setCurrentPage(1)
        }}
        searchPlaceholder="Rechercher par référence, enseignant, matière, salle ou groupe..."
        hasActiveFilters={Boolean(search.trim()) || statusTab !== 'all'}
        onReset={handleReset}
      />

      <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
        <div className="[&>div]:rounded-none [&>div]:border-0">
          <DataTable
            columns={columns}
            rows={paginatedRequests}
            minWidthClass="min-w-[840px]"
            emptyTitle="Aucune demande dans cette catégorie"
            emptyDescription="Modifiez le statut sélectionné ou la recherche."
            onResetFilters={handleReset}
            onRowClick={(req) => openReviewModal(req)}
          />
        </div>
        <Pagination
          currentPage={safePage}
          totalItems={filteredRequests.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
        />
      </div>

      <Modal
        isOpen={Boolean(selectedRequest)}
        onClose={() => setSelectedRequest(null)}
        title={
          selectedRequest
            ? `${selectedRequest.id} — ${selectedRequest.subject}`
            : ''
        }
        subtitle={
          selectedRequest
            ? `${selectedRequest.type} • ${selectedRequest.professor} • ${selectedRequest.classGroup}`
            : ''
        }
        size="lg"
      >
        {selectedRequest && (
          <div className="space-y-4 text-xs">
            <dl className="grid grid-cols-1 divide-y divide-[var(--color-border)] rounded-md border border-[var(--color-border)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="p-3">
                <dt className="text-[var(--color-text-muted)]">Horaire actuel</dt>
                <dd className="mt-1 font-medium text-[var(--color-text-primary)]">
                  {selectedRequest.currentSchedule}
                </dd>
              </div>
              <div className="p-3">
                <dt className="text-[var(--color-text-muted)]">
                  Créneau & salle demandés
                </dt>
                <dd className="mt-1 font-medium text-[var(--color-text-primary)]">
                  {selectedRequest.proposedDate} • {selectedRequest.proposedTime}{' '}
                  (<span className="font-mono">{selectedRequest.preferredRoom}</span>)
                </dd>
              </div>
            </dl>

            <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
              <p className="font-medium text-[var(--color-text-secondary)]">
                Justification pédagogique
              </p>
              <p className="mt-1 leading-relaxed text-[var(--color-text-primary)]">
                {selectedRequest.justification}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {selectedRequest.requiredEquipment.map((eq) => (
                  <span
                    key={eq}
                    className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2 py-0.5 text-[11px] text-[var(--color-text-secondary)]"
                  >
                    {eq}
                  </span>
                ))}
              </div>
            </div>

            <div
              className={`flex items-start gap-2 rounded-md border p-3 ${
                selectedRequest.hasConflict
                  ? 'border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] text-[var(--color-warning)]'
                  : 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]'
              }`}
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Vérification de disponibilité</p>
                <p className="mt-0.5">{selectedRequest.conflictStatus}</p>
              </div>
            </div>

            {selectedRequest.status === 'pending' ? (
              <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
                <FormField
                  label="Motif de refus (obligatoire en cas de rejet)"
                  htmlFor="reject-reason"
                  error={formError}
                >
                  <TextareaInput
                    id="reject-reason"
                    rows={2}
                    value={rejectReason}
                    onChange={(e) => {
                      setRejectReason(e.target.value)
                      setFormError('')
                    }}
                    placeholder="Ex. : Conflit prioritaire sur la salle demandée..."
                  />
                </FormField>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button
                    variant="danger"
                    onClick={() => handleDecision('rejected')}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Rejeter la demande
                  </Button>
                  <Button
                    variant="success"
                    onClick={() => handleDecision('approved')}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Approuver (simulation)
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
                <p className="font-medium text-[var(--color-text-secondary)]">
                  Décision enregistrée
                </p>
                <p className="mt-1 text-[var(--color-text-primary)]">
                  {selectedRequest.decisionNote}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
