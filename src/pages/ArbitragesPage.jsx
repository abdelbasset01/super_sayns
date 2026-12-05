import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Scale, XCircle } from 'lucide-react'
import Button from '../components/ui/Button'
import EmptyState from '../components/ui/EmptyState'
import { FormField, TextareaInput } from '../components/ui/FormField'
import PageHeader from '../components/ui/PageHeader'
import PriorityBadge from '../components/ui/PriorityBadge'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import { getArbitrages, resolveArbitration } from '../lib/api'
import { ROLE_LABELS } from '../lib/roleRoutes'
import { supabase } from '../lib/supabase'

function formatSlot(startIso, endIso) {
  if (!startIso || !endIso) return '—'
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

export default function ArbitragesPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [search, setSearch] = useState('')
  const [reasons, setReasons] = useState({})
  const [rowErrors, setRowErrors] = useState({})
  const [processingId, setProcessingId] = useState(null)
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    getArbitrages()
      .then((rows) => {
        if (active) setItems(rows)
      })
      .catch((err) => {
        if (active) setLoadError(err.message || 'Impossible de charger les arbitrages.')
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
      .channel('arbitrages-bookings-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'bookings' },
        () => setReloadTick((tick) => tick + 1),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'bookings' },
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (item) =>
        String(item.id).includes(q) ||
        (item.room_code || '').toLowerCase().includes(q) ||
        (item.building_name || '').toLowerCase().includes(q) ||
        (item.requester_name || '').toLowerCase().includes(q) ||
        (item.purpose || '').toLowerCase().includes(q) ||
        (item.displaced_booking?.requester_name || '').toLowerCase().includes(q) ||
        (item.displaced_booking?.purpose || '').toLowerCase().includes(q),
    )
  }, [items, search])

  const handleReasonChange = (bookingId, value) => {
    setReasons((prev) => ({ ...prev, [bookingId]: value }))
    if (value.trim()) {
      setRowErrors((prev) => ({ ...prev, [bookingId]: '' }))
    }
  }

  const handleDecision = async (item, approve) => {
    const reason = (reasons[item.id] || '').trim()
    if (!reason) {
      setRowErrors((prev) => ({
        ...prev,
        [item.id]: 'Un motif est obligatoire pour enregistrer la décision.',
      }))
      return
    }

    setProcessingId(item.id)
    setFeedback('')
    setRowErrors((prev) => ({ ...prev, [item.id]: '' }))

    try {
      await resolveArbitration(item.id, approve, reason)
      setFeedback(
        approve
          ? `Arbitrage #${item.id} accepté : la réservation prioritaire est confirmée et la réservation déplacée a été notifiée.`
          : `Arbitrage #${item.id} refusé : la réservation existante est maintenue.`,
      )
      setReasons((prev) => {
        const next = { ...prev }
        delete next[item.id]
        return next
      })
      setReloadTick((tick) => tick + 1)
    } catch (err) {
      setRowErrors((prev) => ({
        ...prev,
        [item.id]: err.message || 'Erreur lors de la décision d’arbitrage.',
      }))
    } finally {
      setProcessingId(null)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Arbitrages de priorité"
        subtitle="Comparez la demande prioritaire et la réservation existante, puis tranchez avec un motif obligatoire."
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Rechercher par salle, demandeur, objet ou référence..."
        onReset={search ? () => setSearch('') : undefined}
        hasActiveFilters={Boolean(search.trim())}
      />

      {feedback && (
        <div
          role="status"
          className="rounded border border-[var(--color-status-success-border)] bg-[var(--color-status-success-bg)] px-4 py-2.5 text-xs font-medium text-[var(--color-status-success-text)]"
        >
          {feedback}
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-4 py-3 text-xs text-[var(--color-status-danger-text)]"
        >
          <span>{loadError}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setReloadTick((tick) => tick + 1)}
          >
            Réessayer
          </Button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Scale}
          title="Aucun arbitrage en cours"
          description={
            search.trim()
              ? 'Aucun dossier d’arbitrage ne correspond à votre recherche.'
              : 'Aucune demande prioritaire n’est actuellement en conflit avec une réservation existante.'
          }
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const displaced = item.displaced_booking
            const isBusy = processingId === item.id

            return (
              <section
                key={item.id}
                className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                      Dossier #{item.id} — {item.room_code}
                    </span>
                    <span className="text-xs text-[var(--color-text-secondary)]">
                      {item.building_name}
                      {item.room_entity_name ? ` • ${item.room_entity_name}` : ''}
                    </span>
                    <StatusBadge label="Arbitrage" tone="warning" />
                    {item.is_inter_department && (
                      <StatusBadge label="Inter-départements" tone="danger" />
                    )}
                    {item.room_entity_kind === 'faculte' && (
                      <StatusBadge label="Usage commun" tone="neutral" />
                    )}
                  </div>
                  <span className="text-xs font-medium tabular-nums text-[var(--color-text-secondary)]">
                    {formatSlot(item.start_at, item.end_at)}
                  </span>
                </div>

                {/* Comparaison côte à côte */}
                <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {/* Demande prioritaire */}
                  <div className="rounded border border-[var(--color-primary-soft)] bg-[var(--color-primary-soft)]/35 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--color-primary-dark)]">
                        Demande prioritaire (entrante)
                      </span>
                      <PriorityBadge usage={item.usage} />
                    </div>
                    <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
                      <div>
                        <dt className="text-[11px] text-[var(--color-text-muted)]">
                          Demandeur
                        </dt>
                        <dd className="font-medium text-[var(--color-text-primary)]">
                          {item.requester_name}
                          {item.requester_role
                            ? ` (${ROLE_LABELS[item.requester_role] || item.requester_role})`
                            : ''}
                          {item.requester_entity_name && (
                            <span className="block text-[11px] text-[var(--color-text-secondary)]">
                              {item.requester_entity_name}
                            </span>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[var(--color-text-muted)]">
                          Effectif
                        </dt>
                        <dd className="font-medium tabular-nums text-[var(--color-text-primary)]">
                          {item.headcount} places
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[11px] text-[var(--color-text-muted)]">
                          Objet
                        </dt>
                        <dd className="font-medium text-[var(--color-text-primary)]">
                          {item.purpose || '—'}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Réservation déplacée */}
                  <div className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)]/45 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--color-status-danger-text)]">
                        Réservation existante (à déplacer)
                      </span>
                      {displaced?.usage && <PriorityBadge usage={displaced.usage} />}
                    </div>
                    {displaced ? (
                      <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
                        <div>
                          <dt className="text-[11px] text-[var(--color-text-muted)]">
                            Occupant actuel
                          </dt>
                          <dd className="font-medium text-[var(--color-text-primary)]">
                            {displaced.requester_name}
                            {displaced.requester_role
                              ? ` (${ROLE_LABELS[displaced.requester_role] || displaced.requester_role})`
                              : ''}
                            {displaced.entity_name && (
                              <span className="block text-[11px] text-[var(--color-text-secondary)]">
                                {displaced.entity_name}
                              </span>
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-[var(--color-text-muted)]">
                            Réf. / Effectif
                          </dt>
                          <dd className="font-medium tabular-nums text-[var(--color-text-primary)]">
                            #{displaced.id} • {displaced.headcount} pl.
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-[11px] text-[var(--color-text-muted)]">
                            Objet & créneau
                          </dt>
                          <dd className="font-medium text-[var(--color-text-primary)]">
                            {displaced.purpose} ({formatSlot(displaced.start_at, displaced.end_at)})
                          </dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="mt-2 text-[var(--color-text-secondary)]">
                        Réservation en conflit non détaillée.
                      </p>
                    )}
                  </div>
                </div>

                {/* Motif obligatoire + actions */}
                <div className="mt-3 space-y-2 border-t border-[var(--color-border)] pt-3">
                  <FormField
                    label="Motif de la décision"
                    htmlFor={`arb-reason-${item.id}`}
                    required
                    error={rowErrors[item.id]}
                  >
                    <TextareaInput
                      id={`arb-reason-${item.id}`}
                      rows={2}
                      value={reasons[item.id] || ''}
                      onChange={(e) => handleReasonChange(item.id, e.target.value)}
                      placeholder="Ex. : Examen officiel prioritaire, réunion déplacée vers un autre créneau..."
                    />
                  </FormField>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleDecision(item, false)}
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Refuser la demande prioritaire
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleDecision(item, true)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Accepter et déplacer
                    </Button>
                  </div>
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
