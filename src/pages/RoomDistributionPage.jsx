import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Building2,
  CheckSquare,
  Landmark,
  Layers,
  Users,
} from 'lucide-react'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import { FormField, SelectInput, TextInput } from '../components/ui/FormField'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import StatusBadge from '../components/ui/StatusBadge'
import {
  assignRoomsToEntity,
  listAdminRooms,
  listEntities,
  ROOM_TYPE_OPTIONS,
} from '../lib/api'

function isAssignedEntity(entity) {
  return Boolean(
    entity && (entity.kind === 'departement' || entity.kind === 'faculte'),
  )
}

function getEntityDisplayLabel(entity) {
  if (!isAssignedEntity(entity)) return 'Non attribuée'
  if (entity.kind === 'faculte') return 'Faculté – usage commun'
  return entity.name
}

export default function RoomDistributionPage() {
  const [rooms, setRooms] = useState([])
  const [entities, setEntities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const [selectedIds, setSelectedIds] = useState([])
  const [targetEntityId, setTargetEntityId] = useState('')
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Filtres de l'arborescence
  const [typeFilter, setTypeFilter] = useState('')
  const [ownerFilter, setOwnerFilter] = useState('')
  const [codeSearch, setCodeSearch] = useState('')

  // Modale bloc sélectionné
  const [activeBuildingId, setActiveBuildingId] = useState(null)
  const [modalFloorFilter, setModalFloorFilter] = useState('all')

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [roomRows, entityRows] = await Promise.all([
        listAdminRooms(),
        listEntities(),
      ])
      setRooms(roomRows)
      setEntities(entityRows)
      if (!targetEntityId && entityRows.length > 0) {
        const firstAssignable = entityRows.find(
          (e) => e.kind === 'departement' || e.kind === 'faculte',
        )
        if (firstAssignable) setTargetEntityId(String(firstAssignable.id))
      }
    } catch (err) {
      setError(err.message || 'Impossible de charger la répartition des salles.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const assignableEntities = useMemo(
    () => entities.filter((e) => e.kind === 'departement' || e.kind === 'faculte'),
    [entities],
  )

  const entityMap = useMemo(() => {
    const map = new Map()
    entities.forEach((e) => map.set(e.id, e))
    return map
  }, [entities])

  const filteredRooms = useMemo(() => {
    const q = codeSearch.trim().toLowerCase()
    return rooms.filter((room) => {
      if (typeFilter && room.type !== typeFilter) return false
      if (ownerFilter) {
        const owner = entityMap.get(room.entity_id)
        if (ownerFilter === 'unassigned') {
          if (isAssignedEntity(owner)) return false
        } else if (String(room.entity_id) !== String(ownerFilter)) {
          return false
        }
      }
      if (q && !room.code.toLowerCase().includes(q)) return false
      return true
    })
  }, [rooms, typeFilter, ownerFilter, codeSearch, entityMap])

  // Arbre Bâtiment -> Niveau -> Salles
  const tree = useMemo(() => {
    const bMap = new Map()
    filteredRooms.forEach((room) => {
      if (!bMap.has(room.building_id)) {
        bMap.set(room.building_id, {
          building_id: room.building_id,
          building_name: room.building_name,
          floors: new Map(),
          roomIds: [],
        })
      }
      const bNode = bMap.get(room.building_id)
      bNode.roomIds.push(room.id)
      const lvl = room.level ?? 0
      if (!bNode.floors.has(lvl)) {
        bNode.floors.set(lvl, {
          level: lvl,
          label: lvl === 0 ? 'RDC' : `Niveau ${lvl}`,
          rooms: [],
          roomIds: [],
        })
      }
      const fNode = bNode.floors.get(lvl)
      fNode.rooms.push(room)
      fNode.roomIds.push(room.id)
    })

    return Array.from(bMap.values()).map((b) => {
      const floors = Array.from(b.floors.values()).sort((a, c) => a.level - c.level)
      const allRoomsInBuilding = floors.flatMap((f) => f.rooms)
      const totalNominal = allRoomsInBuilding.reduce(
        (acc, r) => acc + (r.capacity_nominal || 0),
        0,
      )
      const totalMax = allRoomsInBuilding.reduce(
        (acc, r) => acc + (r.capacity_max || 0),
        0,
      )
      const unassignedCount = allRoomsInBuilding.filter(
        (r) => !isAssignedEntity(entityMap.get(r.entity_id)),
      ).length
      const ownerSet = new Set(
        allRoomsInBuilding.map((r) => getEntityDisplayLabel(entityMap.get(r.entity_id))),
      )
      return {
        ...b,
        floors,
        totalNominal,
        totalMax,
        unassignedCount,
        ownerSummary:
          ownerSet.size === 1
            ? Array.from(ownerSet)[0]
            : `${ownerSet.size} entités`,
      }
    })
  }, [filteredRooms, entityMap])

  const activeBuilding = useMemo(
    () => tree.find((b) => b.building_id === activeBuildingId) || null,
    [tree, activeBuildingId],
  )

  // Tableau récapitulatif par département / usage commun + Non attribuée
  const summaryRows = useMemo(() => {
    const buildSummaryRow = (id, name, kind, owned) => {
      const totalNominal = owned.reduce(
        (acc, r) => acc + (r.capacity_nominal || 0),
        0,
      )
      const totalMax = owned.reduce((acc, r) => acc + (r.capacity_max || 0), 0)
      const byType = {}
      ROOM_TYPE_OPTIONS.forEach((t) => {
        byType[t.value] = owned.filter((r) => r.type === t.value).length
      })
      return {
        id,
        name,
        kind,
        roomCount: owned.length,
        totalNominal,
        totalMax,
        byType,
      }
    }

    const rows = assignableEntities.map((ent) =>
      buildSummaryRow(
        ent.id,
        getEntityDisplayLabel(ent),
        ent.kind,
        rooms.filter((r) => r.entity_id === ent.id),
      ),
    )

    const unassignedRooms = rooms.filter(
      (r) => !isAssignedEntity(entityMap.get(r.entity_id)),
    )
    rows.push(
      buildSummaryRow('unassigned', 'Non attribuée', 'unassigned', unassignedRooms),
    )

    return rows
  }, [assignableEntities, rooms, entityMap])

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  const toggleIds = (ids) => {
    const allSelected = ids.every((id) => selectedSet.has(id))
    if (allSelected) {
      const removeSet = new Set(ids)
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)))
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])))
    }
  }

  const handleAssign = async (event) => {
    event.preventDefault()
    setError('')
    setFeedback('')

    if (selectedIds.length === 0) {
      setError('Sélectionnez au moins une salle, un niveau ou un bâtiment.')
      return
    }
    if (!targetEntityId) {
      setError('Sélectionnez un département ou « Faculté – usage commun ».')
      return
    }

    setSubmitting(true)
    try {
      const res = await assignRoomsToEntity(selectedIds, targetEntityId, reason)
      const targetEntity = entityMap.get(Number(targetEntityId))
      const label = targetEntity
        ? getEntityDisplayLabel(targetEntity)
        : res?.target_entity_name || 'l’entité cible'
      setFeedback(
        `${res?.updated_count ?? selectedIds.length} salle(s) affectée(s) à « ${label} ». Les chefs de département concernés ont été notifiés.`,
      )
      setSelectedIds([])
      setReason('')
      await loadData()
    } catch (err) {
      setError(err.message || 'Erreur lors de l’affectation des salles.')
    } finally {
      setSubmitting(false)
    }
  }

  const summaryColumns = [
    {
      key: 'name',
      label: 'Entité / Département',
      render: (row) => (
        <span className="font-semibold text-[var(--color-text-primary)]">
          {row.name}
        </span>
      ),
    },
    {
      key: 'roomCount',
      label: 'Salles',
      render: (row) => <span className="font-semibold tabular-nums">{row.roomCount}</span>,
    },
    {
      key: 'capacity',
      label: 'Capacité totale',
      render: (row) => (
        <span className="tabular-nums">
          {row.totalNominal} <span className="text-[var(--color-text-muted)]">(max {row.totalMax})</span>
        </span>
      ),
    },
    ...ROOM_TYPE_OPTIONS.map((t) => ({
      key: `type_${t.value}`,
      label: t.label,
      render: (row) => (
        <span className="tabular-nums text-[var(--color-text-secondary)]">
          {row.byType[t.value] || 0}
        </span>
      ),
    })),
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Répartition des salles"
        subtitle="Sélectionnez des salles, un niveau entier ou un bâtiment entier pour les affecter à un département ou à l’usage commun de la faculté."
      />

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
          className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-4 py-2.5 text-xs text-[var(--color-status-danger-text)]"
        >
          {error}
        </div>
      )}

      {/* Barre d'affectation */}
      <form
        onSubmit={handleAssign}
        className="grid grid-cols-1 gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-left sm:grid-cols-4 sm:items-end"
      >
        <FormField label="Attribuer à" htmlFor="assign-entity" required>
          <SelectInput
            id="assign-entity"
            value={targetEntityId}
            onChange={(e) => setTargetEntityId(e.target.value)}
            required
          >
            <option value="">Choisir une affectation...</option>
            {assignableEntities.map((ent) => (
              <option key={ent.id} value={ent.id}>
                {getEntityDisplayLabel(ent)}
              </option>
            ))}
          </SelectInput>
        </FormField>

        <FormField label="Motif (journal d’audit)" htmlFor="assign-reason" className="sm:col-span-2">
          <TextInput
            id="assign-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex. : Mutualisation des amphithéâtres pour les examens"
          />
        </FormField>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            variant="primary"
            disabled={submitting || selectedIds.length === 0}
            className="w-full sm:w-auto"
          >
            <CheckSquare className="h-4 w-4" aria-hidden="true" />
            {submitting
              ? 'Application...'
              : `Attribuer (${selectedIds.length})`}
          </Button>
          {selectedIds.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds([])}
            >
              Tout désélectionner
            </Button>
          )}
        </div>
      </form>

      {/* Tableau récapitulatif par département */}
      <section className="space-y-2 text-left">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Récapitulatif par département et usage commun
        </h2>
        <DataTable
          columns={summaryColumns}
          rows={summaryRows}
          loading={loading}
          minWidthClass="min-w-[780px]"
          emptyTitle="Aucune entité disponible"
        />
      </section>

      {/* Arborescence Bâtiment -> Niveau -> Salles */}
      <section className="space-y-3 text-left">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Arborescence des locaux (Bâtiment → Niveau → Salles)
          </h2>
          <span className="text-xs tabular-nums text-[var(--color-text-secondary)]">
            {filteredRooms.length} / {rooms.length} salle(s) affichée(s)
          </span>
        </div>

        {/* Filtres au-dessus de l'arborescence */}
        <div className="grid grid-cols-1 gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 sm:grid-cols-4 sm:items-end">
          <FormField label="Rechercher par code" htmlFor="tree-search-code">
            <TextInput
              id="tree-search-code"
              value={codeSearch}
              onChange={(e) => setCodeSearch(e.target.value)}
              placeholder="Ex. : A-101, AMPHI..."
            />
          </FormField>

          <FormField label="Type de salle" htmlFor="tree-filter-type">
            <SelectInput
              id="tree-filter-type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">Tous les types</option>
              {ROOM_TYPE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Propriétaire actuel" htmlFor="tree-filter-owner">
            <SelectInput
              id="tree-filter-owner"
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
            >
              <option value="">Tous les propriétaires</option>
              {assignableEntities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {getEntityDisplayLabel(ent)}
                </option>
              ))}
              <option value="unassigned">Non attribuée</option>
            </SelectInput>
          </FormField>

          <div>
            {(typeFilter || ownerFilter || codeSearch.trim()) && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setTypeFilter('')
                  setOwnerFilter('')
                  setCodeSearch('')
                }}
              >
                Réinitialiser
              </Button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="h-48 animate-pulse rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)]" />
        ) : tree.length === 0 ? (
          <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-xs text-[var(--color-text-secondary)]">
            Aucune salle trouvée.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tree.map((building) => {
              const allBuildingSelected =
                building.roomIds.length > 0 &&
                building.roomIds.every((id) => selectedSet.has(id))
              const someBuildingSelected =
                !allBuildingSelected &&
                building.roomIds.some((id) => selectedSet.has(id))
              const selectedCountInBlock = building.roomIds.filter((id) =>
                selectedSet.has(id),
              ).length
              const isAmphi = building.building_name
                .toLowerCase()
                .includes('amphi')
              const BlockIcon = isAmphi ? Landmark : Building2

              return (
                <div
                  key={building.building_id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setActiveBuildingId(building.building_id)
                    setModalFloorFilter('all')
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setActiveBuildingId(building.building_id)
                      setModalFloorFilter('all')
                    }
                  }}
                  className={`group flex cursor-pointer flex-col justify-between rounded-md border p-4 text-left transition-colors duration-150 ease-out ${
                    allBuildingSelected || someBuildingSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/30'
                      : 'border-[var(--color-border)] bg-[var(--color-bg-surface)] hover:border-[var(--color-primary-border)] hover:bg-[var(--color-bg-hover)]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-primary)] group-hover:bg-[var(--color-primary-soft)]">
                          <BlockIcon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                            {building.building_name}
                          </h3>
                          <p className="text-[11px] text-[var(--color-text-secondary)]">
                            {building.floors.length} niveau(x) • {building.ownerSummary}
                          </p>
                        </div>
                      </div>

                      <input
                        type="checkbox"
                        aria-label={`Sélectionner tout ${building.building_name}`}
                        checked={allBuildingSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = someBuildingSelected
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleIds(building.roomIds)}
                        className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-primary)]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs">
                      <div className="flex items-center gap-1.5 text-[var(--color-text-secondary)]">
                        <Layers className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                        <span className="font-semibold tabular-nums text-[var(--color-text-primary)]">
                          {building.roomIds.length}
                        </span>{' '}
                        salle(s)
                      </div>
                      <div className="flex items-center gap-1.5 text-[var(--color-text-secondary)]">
                        <Users className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                        <span className="font-semibold tabular-nums text-[var(--color-text-primary)]">
                          {building.totalNominal}
                        </span>{' '}
                        pl.
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedCountInBlock > 0 && (
                        <StatusBadge
                          label={`${selectedCountInBlock} sélectionnée(s)`}
                          tone="info"
                        />
                      )}
                      {building.unassignedCount > 0 && (
                        <StatusBadge
                          label={`${building.unassignedCount} non attribuée(s)`}
                          tone="danger"
                        />
                      )}
                    </div>
                    <span className="ml-auto inline-flex items-center gap-1 font-medium text-[var(--color-primary)] group-hover:translate-x-0.5 transition-transform">
                      Ouvrir
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Modale premium des salles du bloc */}
      <Modal
        isOpen={Boolean(activeBuilding)}
        onClose={() => setActiveBuildingId(null)}
        title={activeBuilding ? activeBuilding.building_name : ''}
        subtitle={
          activeBuilding
            ? `${activeBuilding.roomIds.length} salle(s) • Capacité ${activeBuilding.totalNominal} pl. (max ${activeBuilding.totalMax})`
            : ''
        }
        size="xl"
      >
        {activeBuilding && (
          <div className="space-y-4">
            {/* Barre d'actions du bloc */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {activeBuilding.floors.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setModalFloorFilter('all')}
                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        modalFloorFilter === 'all'
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]'
                      }`}
                    >
                      Tous ({activeBuilding.roomIds.length})
                    </button>
                    {activeBuilding.floors.map((fl) => (
                      <button
                        key={fl.level}
                        type="button"
                        onClick={() => setModalFloorFilter(String(fl.level))}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                          modalFloorFilter === String(fl.level)
                            ? 'bg-[var(--color-primary)] text-white'
                            : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]'
                        }`}
                      >
                        {fl.label} ({fl.rooms.length})
                      </button>
                    ))}
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeBuilding.unassignedCount > 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const unassignedIds = activeBuilding.floors
                        .flatMap((f) => f.rooms)
                        .filter((r) => !isAssignedEntity(entityMap.get(r.entity_id)))
                        .map((r) => r.id)
                      setSelectedIds((prev) =>
                        Array.from(new Set([...prev, ...unassignedIds])),
                      )
                    }}
                  >
                    Sélectionner non attribuées ({activeBuilding.unassignedCount})
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleIds(activeBuilding.roomIds)}
                >
                  {activeBuilding.roomIds.every((id) => selectedSet.has(id))
                    ? 'Tout désélectionner'
                    : 'Tout sélectionner'}
                </Button>
              </div>
            </div>

            {/* Grille des classes / salles du bloc */}
            <div className="max-h-[45vh] space-y-4 overflow-y-auto pr-1">
              {activeBuilding.floors
                .filter(
                  (fl) =>
                    modalFloorFilter === 'all' ||
                    String(fl.level) === modalFloorFilter,
                )
                .map((floor) => {
                  const allFloorSelected =
                    floor.roomIds.length > 0 &&
                    floor.roomIds.every((id) => selectedSet.has(id))
                  const someFloorSelected =
                    !allFloorSelected &&
                    floor.roomIds.some((id) => selectedSet.has(id))

                  return (
                    <div key={floor.level} className="space-y-2">
                      <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-1.5">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
                          <input
                            type="checkbox"
                            checked={allFloorSelected}
                            ref={(el) => {
                              if (el) el.indeterminate = someFloorSelected
                            }}
                            onChange={() => toggleIds(floor.roomIds)}
                            className="h-4 w-4 accent-[var(--color-primary)]"
                          />
                          <span>{floor.label}</span>
                        </label>
                        <span className="text-[11px] tabular-nums text-[var(--color-text-secondary)]">
                          {floor.rooms.length} salle(s)
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {floor.rooms.map((room) => {
                          const isChecked = selectedSet.has(room.id)
                          const ownerEntity = entityMap.get(room.entity_id)
                          const assigned = isAssignedEntity(ownerEntity)
                          const ownerLabel = assigned
                            ? getEntityDisplayLabel(ownerEntity)
                            : 'Non attribuée'
                          const isCommon = ownerEntity?.kind === 'faculte'

                          return (
                            <label
                              key={room.id}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-md border p-2.5 text-xs transition-colors ${
                                isChecked
                                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/50'
                                  : 'border-[var(--color-border)] bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-hover)]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleIds([room.id])}
                                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-primary)]"
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-1">
                                  <span className="font-semibold text-[var(--color-primary)]">
                                    {room.code}
                                  </span>
                                  <StatusBadge
                                    label={ownerLabel}
                                    tone={
                                      !assigned
                                        ? 'danger'
                                        : isCommon
                                          ? 'warning'
                                          : 'neutral'
                                    }
                                  />
                                </div>
                                <p className="text-[11px] text-[var(--color-text-secondary)]">
                                  {room.type_label} • {room.capacity_nominal} pl. (max {room.capacity_max})
                                </p>
                              </div>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
            </div>

            {/* Formulaire d'attribution intégré dans la modale */}
            <form
              onSubmit={handleAssign}
              className="grid grid-cols-1 gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3 text-left sm:grid-cols-4 sm:items-end"
            >
              <FormField label="Attribuer la sélection à" htmlFor="modal-assign-entity" required>
                <SelectInput
                  id="modal-assign-entity"
                  value={targetEntityId}
                  onChange={(e) => setTargetEntityId(e.target.value)}
                  required
                >
                  <option value="">Choisir une affectation...</option>
                  {assignableEntities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {getEntityDisplayLabel(ent)}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField
                label="Motif (journal d’audit)"
                htmlFor="modal-assign-reason"
                className="sm:col-span-2"
              >
                <TextInput
                  id="modal-assign-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex. : Attribution des salles du bloc"
                />
              </FormField>

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={submitting || selectedIds.length === 0}
                  className="w-full sm:w-auto"
                >
                  <CheckSquare className="h-4 w-4" aria-hidden="true" />
                  {submitting
                    ? 'Application...'
                    : `Attribuer (${selectedIds.length})`}
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  )
}
