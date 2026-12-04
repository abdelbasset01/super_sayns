import { useMemo, useState } from 'react'
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react'
import Button from '../ui/Button'
import { FormField, SelectInput, TextInput } from '../ui/FormField'

export default function CalendarFilterBar({
  buildings,
  entities,
  rooms,
  isRectorat = false,
  faculties = [],
  facultyId = '',
  onFacultyChange,
  buildingId,
  onBuildingChange,
  roomId,
  onRoomChange,
  entityId,
  onEntityChange,
  searchPurpose,
  onSearchPurposeChange,
  onlyMine,
  onOnlyMineChange,
  includeCancelled,
  onIncludeCancelledChange,
  onReset,
}) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const [roomSearch, setRoomSearch] = useState('')

  const availableRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase()
    return rooms.filter((r) => {
      if (buildingId && String(r.building_id) !== String(buildingId)) {
        return false
      }
      if (!q) return true
      return (
        r.code.toLowerCase().includes(q) ||
        r.building_name.toLowerCase().includes(q)
      )
    })
  }, [rooms, buildingId, roomSearch])

  const activeFiltersCount =
    (facultyId ? 1 : 0) +
    (buildingId ? 1 : 0) +
    (roomId ? 1 : 0) +
    (entityId ? 1 : 0) +
    (searchPurpose.trim() ? 1 : 0) +
    (onlyMine ? 1 : 0) +
    (includeCancelled ? 1 : 0)

  return (
    <section
      aria-label="Filtres du calendrier"
      className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 text-left"
    >
      {/* En-tête mobile pour déplier les filtres */}
      <div className="flex items-center justify-between gap-2 md:hidden">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setMobileFiltersOpen((prev) => !prev)}
          aria-expanded={mobileFiltersOpen}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Filtres{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
        </Button>

        <Button variant="ghost" size="sm" onClick={onReset}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Réinitialiser
        </Button>
      </div>

      <div
        className={`${
          mobileFiltersOpen ? 'mt-3 block' : 'hidden'
        } space-y-3 md:mt-0 md:block`}
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {isRectorat && (
            <FormField label="Faculté" htmlFor="cal-faculty">
              <SelectInput
                id="cal-faculty"
                value={facultyId}
                onChange={(e) => {
                  onFacultyChange?.(e.target.value)
                  onBuildingChange('')
                  onRoomChange('')
                }}
              >
                <option value="">Toutes les facultés</option>
                {faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          )}

          <FormField label="Bâtiment" htmlFor="cal-building">
            <SelectInput
              id="cal-building"
              value={buildingId}
              onChange={(e) => {
                onBuildingChange(e.target.value)
                onRoomChange('')
              }}
            >
              <option value="">Tous les bâtiments</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Salle" htmlFor="cal-room-select">
            <div className="space-y-1">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={roomSearch}
                  onChange={(e) => setRoomSearch(e.target.value)}
                  placeholder="Filtrer une salle..."
                  aria-label="Rechercher dans la liste des salles"
                  className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] py-1 pr-2.5 pl-8 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-[var(--color-bg-surface)] focus:outline-none"
                />
              </div>
              <SelectInput
                id="cal-room-select"
                value={roomId}
                onChange={(e) => onRoomChange(e.target.value)}
              >
                <option value="">
                  Toutes les salles ({availableRooms.length})
                </option>
                {availableRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.building_name}
                  </option>
                ))}
              </SelectInput>
            </div>
          </FormField>

          <FormField label="Entité (département)" htmlFor="cal-entity">
            <SelectInput
              id="cal-entity"
              value={entityId}
              onChange={(e) => onEntityChange(e.target.value)}
            >
              <option value="">Toutes les entités</option>
              {entities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.name}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Objet / Classe (ex. : L3 Info)" htmlFor="cal-search">
            <TextInput
              id="cal-search"
              type="search"
              value={searchPurpose}
              onChange={(e) => onSearchPurposeChange(e.target.value)}
              placeholder="Rechercher un cours, L3 Info..."
            />
          </FormField>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-2.5">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--color-text-primary)]">
              <input
                type="checkbox"
                role="switch"
                aria-checked={onlyMine}
                checked={onlyMine}
                onChange={(e) => onOnlyMineChange(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              <span>Mes réservations uniquement</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--color-text-primary)]">
              <input
                type="checkbox"
                role="switch"
                aria-checked={includeCancelled}
                checked={includeCancelled}
                onChange={(e) => onIncludeCancelledChange(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              <span>Afficher les annulées et refusées</span>
            </label>
          </div>

          <div className="hidden md:block">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setRoomSearch('')
                onReset()
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Réinitialiser
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
