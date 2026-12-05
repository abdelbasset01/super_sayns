import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Eye, XCircle } from 'lucide-react'
import Button from '../components/ui/Button'
import EmptyState from '../components/ui/EmptyState'
import { FormField, TextareaInput } from '../components/ui/FormField'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import PriorityBadge from '../components/ui/PriorityBadge'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import {
  decideBookingRequest,
  getPendingValidationRequests,
} from '../lib/api'
import {
  getPriorityByUsage,
  getPriorityRank,
  PRIORITY_LEVELS,
} from '../lib/priorities'
import { supabase } from '../lib/supabase'

const STATUS_META = {
  en_attente: { label: 'En attente', tone: 'warning' },
  arbitrage: { label: 'Arbitrage', tone: 'danger' },
}

function formatDateTime(isoStr) {
  if (!isoStr) return '—'
  const dt = new Date(isoStr)
  return dt.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatSlot(startIso, endIso) {
  const s = new Date(startIso)
  const e = new Date(endIso)
  const datePart = s.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  const startPart = s.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
  const endPart = e.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${datePart} • ${startPart}–${endPart}`
}

export default function RequestsPage() {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [search, setSearch] = useState('')
  const [selectedPriorities, setSelectedPriorities] = useState([])
  const [selectedRequest, setSelectedRequest] = useState(null)
  const [decisionReason, setDecisionReason] = useState('')
  const [formError, setFormError] = useState('')
  const [deciding, setDeciding] = useState(false)

  useEffect(() => {
    let active = true
    getPendingValidationRequests()
      .then((rows) => {
        if (!active) return
        setRequests(rows)
        setLoadError('')
      })
      .catch((err) => {
        if (active) {
          setLoadError(err.message || 'Impossible de charger les demandes.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadTick])

  useEffect(() => {
    const channel = supabase
      .channel('pending-requests-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        () => setReloadTick((tick) => tick + 1),
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setReloadTick((tick) => tick + 1)
        }
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  const togglePriorityFilter = (usage) => {
    setSelectedPriorities((prev) =>
      prev.includes(usage) ? prev.filter((u) => u !== usage) : [...prev, usage],
    )
  }

  // Toujours trié par rang de priorité croissant puis par ancienneté (plus ancien en premier)
  const filteredAndSorted = useMemo(() => {
    const query = search.trim().toLowerCase()
    return requests
      .filter((req) => {
        const matchesPriority =
          selectedPriorities.length === 0 ||
          selectedPriorities.includes(req.usage)
        const matchesSearch =
          !query ||
          String(req.id).includes(query) ||
          (req.requester_name || '').toLowerCase().includes(query) ||
          (req.purpose || '').toLowerCase().includes(query) ||
          (req.room_code || '').toLowerCase().includes(query)
        return matchesPriority && matchesSearch
      })
      .sort((a, b) => {
        const rankDiff = getPriorityRank(a.usage) - getPriorityRank(b.usage)
        if (rankDiff !== 0) return rankDiff
        return (
          new Date(a.created_at || a.start_at).getTime() -
          new Date(b.created_at || b.start_at).getTime()
        )
      })
  }, [requests, search, selectedPriorities])

  // Groupement par niveau de priorité ; les groupes vides sont masqués
  const groupedRequests = useMemo(() => {
    return PRIORITY_LEVELS.map((level) => ({
      level,
      items: filteredAndSorted.filter((req) => req.usage === level.usage),
    })).filter((group) => group.items.length > 0)
  }, [filteredAndSorted])

  const openReviewModal = (request) => {
    setSelectedRequest(request)
    setDecisionReason('')
    setFormError('')
  }

  const handleDecision = async (approve) => {
    if (!selectedRequest) return
    if (!approve && !decisionReason.trim()) {
      setFormError('Veuillez préciser un motif de refus.')
      return
    }

    setDeciding(true)
    setFormError('')
    try {
      await decideBookingRequest(
        selectedRequest.id,
        approve,
        decisionReason.trim(),
        selectedRequest.status,
      )
      const updated = await getPendingValidationRequests()
      setRequests(updated)
      setSelectedRequest(null)
      setDecisionReason('')
    } catch (err) {
      setFormError(err.message || 'Impossible d’enregistrer la décision.')
    } finally {
      setDeciding(false)
    }
  }

  const handleReset = () => {
    setSearch('')
    setSelectedPriorities([])
  }

  const hasActiveFilters =
    Boolean(search.trim()) || selectedPriorities.length > 0

  return (
    <div className="space-y-4">
      <PageHeader
        title="Demandes à valider"
        subtitle="Triées automatiquement par ordre de priorité puis par ancienneté de soumission."
      />

      {/* Recherche + filtre multi-sélection par priorité */}
      <div className="space-y-3">
        <SearchFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Rechercher par référence, demandeur, objet ou salle..."
          hasActiveFilters={hasActiveFilters}
          onReset={handleReset}
        />

        <fieldset className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-3 py-2.5 text-left">
          <legend className="sr-only">Filtrer par priorité</legend>
          <span className="mr-1 text-xs font-medium text-[var(--color-text-secondary)]">
            Priorités :
          </span>
          {PRIORITY_LEVELS.map((level) => {
            const checked = selectedPriorities.includes(level.usage)
            return (
              <label
                key={level.usage}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors ${
                  checked
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] font-medium text-[var(--color-primary)]'
                    : 'border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => togglePriorityFilter(level.usage)}
                  className="accent-[var(--color-primary)]"
                />
                <span>
                  {level.rank} – {level.label}
                </span>
              </label>
            )
          })}
        </fieldset>
      </div>

      {loading ? (
        <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-left text-xs text-[var(--color-text-secondary)]">
          Chargement des demandes...
        </div>
      ) : loadError ? (
        <div role="alert" className="rounded border border-red-300 bg-red-50 p-4 text-left text-xs text-red-800">
          {loadError}
        </div>
      ) : groupedRequests.length === 0 ? (
        <EmptyState
          title="Aucune demande en attente"
          description="Aucune demande ne correspond aux critères sélectionnés."
          actionLabel={hasActiveFilters ? 'Réinitialiser les filtres' : undefined}
          onAction={hasActiveFilters ? handleReset : undefined}
        />
      ) : (
        <div className="space-y-5">
          {groupedRequests.map(({ level, items }) => (
            <section
              key={level.usage}
              aria-label={level.groupHeader}
              className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)]"
            >
              <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-left">
                <h2 className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {level.groupHeader} ({items.length})
                </h2>
                <span className="hidden text-[11px] text-[var(--color-text-secondary)] sm:inline">
                  {level.description}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]">
                      <th className="sticky top-0 z-10 bg-[var(--color-bg-surface)] px-3 py-2 font-semibold">
                        Réf.
                      </th>
                      <th className="sticky top-0 z-10 bg-[var(--color-bg-surface)] px-3 py-2 font-semibold">
                        Priorité
                      </th>
                      <th className="sticky top-0 z-10 bg-[var(--color-bg-surface)] px-3 py-2 font-semibold">
                        Demandeur & objet
                      </th>
                      <th className="sticky top-0 z-10 bg-[var(--color-bg-surface)] px-3 py-2 font-semibold">
                        Salle
                      </th>
                      <th className="sticky top-0 z-10 bg-[var(--color-bg-surface)] px-3 py-2 font-semibold">
                        Créneau demandé
                      </th>
                      <th className="sticky top-0 z-10 bg-[var(--color-bg-surface)] px-3 py-2 font-semibold">
                        Soumise le
                      </th>
                      <th className="sticky top-0 z-10 bg-[var(--color-bg-surface)] px-3 py-2 font-semibold">
                        Statut
                      </th>
                      <th className="sticky top-0 z-10 bg-[var(--color-bg-surface)] px-3 py-2 text-right font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {items.map((req) => {
                      const statusMeta =
                        STATUS_META[req.status] || STATUS_META.en_attente
                      return (
                        <tr
                          key={req.id}
                          onClick={() => openReviewModal(req)}
                          className="cursor-pointer hover:bg-[var(--color-bg-hover)]"
                        >
                          <td className="px-3 py-2.5 font-semibold whitespace-nowrap text-[var(--color-primary)]">
                            #{req.id}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <PriorityBadge usage={req.usage} />
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-[var(--color-text-primary)]">
                              {req.purpose}
                            </p>
                            <p className="text-[11px] text-[var(--color-text-secondary)]">
                              {req.requester_name || 'Demandeur'} •{' '}
                              {req.headcount} pers.
                            </p>
                          </td>
                          <td className="px-3 py-2.5 font-semibold whitespace-nowrap text-[var(--color-text-primary)]">
                            {req.room_code || req.room_id}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-[var(--color-text-primary)]">
                            {formatSlot(req.start_at, req.end_at)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-[var(--color-text-secondary)]">
                            {formatDateTime(req.created_at)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <StatusBadge
                              label={statusMeta.label}
                              tone={statusMeta.tone}
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                openReviewModal(req)
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Examiner
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Panneau / Modale d'examen */}
      <Modal
        isOpen={Boolean(selectedRequest)}
        onClose={() => setSelectedRequest(null)}
        title={
          selectedRequest
            ? `Demande #${selectedRequest.id} — ${selectedRequest.room_code || selectedRequest.room_id}`
            : ''
        }
        subtitle={
          selectedRequest
            ? formatSlot(selectedRequest.start_at, selectedRequest.end_at)
            : ''
        }
        size="lg"
      >
        {selectedRequest && (
          <div className="space-y-4 text-left text-xs">
            {/* Priorité et signification */}
            <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <PriorityBadge usage={selectedRequest.usage} />
                <StatusBadge
                  label={
                    STATUS_META[selectedRequest.status]?.label ||
                    selectedRequest.status
                  }
                  tone={
                    STATUS_META[selectedRequest.status]?.tone || 'warning'
                  }
                />
              </div>
              <p className="mt-1.5 text-[var(--color-text-secondary)]">
                {getPriorityByUsage(selectedRequest.usage).description}
              </p>
            </div>

            {/* Comparaison côte à côte si arbitrage */}
            {selectedRequest.status === 'arbitrage' &&
            selectedRequest.displaced_booking ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)]/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      Demande prioritaire
                    </span>
                    <PriorityBadge usage={selectedRequest.usage} />
                  </div>
                  <p className="mt-2 font-medium text-[var(--color-text-primary)]">
                    {selectedRequest.purpose}
                  </p>
                  <p className="mt-1 text-[var(--color-text-secondary)]">
                    {selectedRequest.requester_name} •{' '}
                    {selectedRequest.headcount} pers.
                  </p>
                  <p className="mt-1 tabular-nums text-[var(--color-text-secondary)]">
                    {formatSlot(
                      selectedRequest.start_at,
                      selectedRequest.end_at,
                    )}
                  </p>
                </div>

                <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      Réservation déplacée
                    </span>
                    <PriorityBadge
                      usage={selectedRequest.displaced_booking.usage}
                    />
                  </div>
                  <p className="mt-2 font-medium text-[var(--color-text-primary)]">
                    {selectedRequest.displaced_booking.purpose}
                  </p>
                  <p className="mt-1 text-[var(--color-text-secondary)]">
                    {selectedRequest.displaced_booking.requester_name} •{' '}
                    {selectedRequest.displaced_booking.headcount} pers.
                  </p>
                  <p className="mt-1 tabular-nums text-[var(--color-text-secondary)]">
                    {formatSlot(
                      selectedRequest.displaced_booking.start_at,
                      selectedRequest.displaced_booking.end_at,
                    )}
                  </p>
                </div>
              </div>
            ) : (
              <dl className="grid grid-cols-1 gap-3 rounded border border-[var(--color-border)] p-3 sm:grid-cols-2">
                <div>
                  <dt className="text-[var(--color-text-muted)]">Demandeur</dt>
                  <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                    {selectedRequest.requester_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--color-text-muted)]">Effectif</dt>
                  <dd className="mt-0.5 font-medium tabular-nums text-[var(--color-text-primary)]">
                    {selectedRequest.headcount} personnes
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[var(--color-text-muted)]">Objet</dt>
                  <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                    {selectedRequest.purpose}
                  </dd>
                </div>
              </dl>
            )}

            <FormField
              label="Motif de décision (obligatoire en cas de refus)"
              htmlFor="val-reason"
              error={formError}
            >
              <TextareaInput
                id="val-reason"
                rows={2}
                value={decisionReason}
                onChange={(e) => {
                  setDecisionReason(e.target.value)
                  setFormError('')
                }}
                placeholder="Précisez la raison de votre décision..."
              />
            </FormField>

            <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--color-border)] pt-3">
              <Button
                variant="danger"
                disabled={deciding}
                onClick={() => handleDecision(false)}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Refuser
              </Button>
              <Button
                variant="primary"
                disabled={deciding}
                onClick={() => handleDecision(true)}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Accepter
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
