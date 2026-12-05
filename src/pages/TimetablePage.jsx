import { useMemo, useState } from 'react'
import { Calendar, Clock, MapPin, User } from 'lucide-react'
import EmptyState from '../components/ui/EmptyState'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import PriorityBadge from '../components/ui/PriorityBadge'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import {
  CALENDAR_STATUS_LEGEND,
  getPriorityByUsage,
  PRIORITY_LEVELS,
} from '../lib/priorities'
import { DEPARTMENTS } from '../data/mockPeople'
import { BUILDINGS, INITIAL_ROOMS } from '../data/mockRooms'
import {
  MONTH_CALENDAR_EVENTS,
  MONTH_LABEL,
  SESSION_TYPE_META,
  TIME_SLOTS,
  TIMETABLE_SESSIONS,
  WEEK_DAYS,
} from '../data/mockSchedule'

function mapSessionToUsage(type) {
  if (type === 'td' || type === 'cours') return 'cours'
  if (type === 'examen') return 'examen'
  if (type === 'reunion') return 'reunion'
  if (type === 'evenement') return 'evenement'
  return 'libre'
}

function getStatusBorderClass(status) {
  if (status === 'Bloqué' || status === 'Annulée') {
    return 'border border-dotted border-[var(--color-border-strong)] opacity-75'
  }
  if (status === 'En attente') {
    return 'border border-dashed border-[var(--color-text-secondary)]'
  }
  if (status === 'Arbitrage') {
    return 'border-2 border-solid border-[var(--color-primary)]'
  }
  return 'border border-solid border-[var(--color-primary)]'
}

export default function TimetablePage() {
  const [viewMode, setViewMode] = useState('week')
  const [selectedDay, setSelectedDay] = useState('lun')
  const [search, setSearch] = useState('')
  const [buildingFilter, setBuildingFilter] = useState('all')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [selectedSession, setSelectedSession] = useState(null)

  const filteredSessions = useMemo(() => {
    const query = search.trim().toLowerCase()
    return TIMETABLE_SESSIONS.filter((ses) => {
      const matchesSearch =
        !query ||
        ses.subject.toLowerCase().includes(query) ||
        ses.professor.toLowerCase().includes(query) ||
        ses.roomCode.toLowerCase().includes(query) ||
        ses.classGroup.toLowerCase().includes(query)
      const matchesBuilding =
        buildingFilter === 'all' || ses.building === buildingFilter
      const matchesDept =
        departmentFilter === 'all' || ses.department === departmentFilter
      const matchesType = typeFilter === 'all' || ses.type === typeFilter
      return matchesSearch && matchesBuilding && matchesDept && matchesType
    })
  }, [search, buildingFilter, departmentFilter, typeFilter])

  const filteredMonthEvents = useMemo(() => {
    const query = search.trim().toLowerCase()
    return MONTH_CALENDAR_EVENTS.filter((ev) => {
      const matchesSearch = !query || ev.title.toLowerCase().includes(query)
      const matchesBuilding =
        buildingFilter === 'all' || ev.building === buildingFilter
      const matchesDept =
        departmentFilter === 'all' || ev.department === departmentFilter
      const matchesType = typeFilter === 'all' || ev.type === typeFilter
      return matchesSearch && matchesBuilding && matchesDept && matchesType
    })
  }, [search, buildingFilter, departmentFilter, typeFilter])

  const roomsForMatrix = useMemo(() => {
    const query = search.trim().toLowerCase()
    return INITIAL_ROOMS.filter((room) => {
      const matchesBuilding =
        buildingFilter === 'all' || room.building === buildingFilter
      const matchesSearch =
        !query ||
        room.code.toLowerCase().includes(query) ||
        room.name.toLowerCase().includes(query)
      return matchesBuilding && matchesSearch
    }).slice(0, 10)
  }, [buildingFilter, search])

  const hasActiveFilters =
    Boolean(search.trim()) ||
    buildingFilter !== 'all' ||
    departmentFilter !== 'all' ||
    typeFilter !== 'all'

  const handleReset = () => {
    setSearch('')
    setBuildingFilter('all')
    setDepartmentFilter('all')
    setTypeFilter('all')
  }

  const visibleDays =
    viewMode === 'day'
      ? WEEK_DAYS.filter((day) => day.id === selectedDay)
      : WEEK_DAYS

  const renderSessionCard = (ses) => {
    const usage = mapSessionToUsage(ses.type)
    const priorityMeta = getPriorityByUsage(usage)
    const borderClass = getStatusBorderClass(ses.status)
    const isPrimaryFilled = usage === 'cours'

    return (
      <button
        key={ses.id}
        type="button"
        onClick={() => setSelectedSession(ses)}
        className={`block w-full rounded p-2 text-left transition-opacity hover:opacity-90 ${priorityMeta.calendarClass} ${borderClass}`}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold">
            {ses.roomCode}
          </span>
          <span
            className={`text-[10px] font-medium ${
              isPrimaryFilled
                ? 'text-white/85'
                : 'text-[var(--color-text-secondary)]'
            }`}
          >
            {priorityMeta.rank} – {priorityMeta.label}
          </span>
        </div>
        <p className="mt-1 text-xs font-semibold">
          {ses.subject}
        </p>
        <p
          className={`mt-0.5 truncate text-[11px] ${
            isPrimaryFilled ? 'text-white/85' : 'text-[var(--color-text-secondary)]'
          }`}
        >
          {ses.professor}
        </p>
        <p
          className={`text-[11px] ${
            isPrimaryFilled ? 'text-white/75' : 'text-[var(--color-text-muted)]'
          }`}
        >
          {ses.classGroup}
        </p>
      </button>
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Calendrier"
        subtitle="Planification par créneaux horaires, salles, enseignants et groupes."
        actions={
          <div
            className="inline-flex flex-wrap rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-0.5"
            role="group"
            aria-label="Mode d’affichage de l’emploi du temps"
          >
            {[
              { key: 'day', label: 'Jour' },
              { key: 'week', label: 'Semaine' },
              { key: 'month', label: 'Mois' },
              { key: 'rooms', label: 'Par salle' },
            ].map((mode) => (
              <button
                key={mode.key}
                type="button"
                onClick={() => setViewMode(mode.key)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === mode.key
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        }
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Rechercher matière, enseignant, salle ou classe..."
        hasActiveFilters={hasActiveFilters}
        onReset={handleReset}
        filters={[
          {
            id: 'building',
            label: 'Filtrer par bâtiment',
            value: buildingFilter,
            onChange: setBuildingFilter,
            options: [
              { value: 'all', label: 'Tous les bâtiments' },
              ...BUILDINGS.map((b) => ({ value: b.name, label: b.name })),
            ],
          },
          {
            id: 'department',
            label: 'Filtrer par département',
            value: departmentFilter,
            onChange: setDepartmentFilter,
            options: [
              { value: 'all', label: 'Tous les départements' },
              ...DEPARTMENTS.map((d) => ({ value: d, label: d })),
            ],
          },
          {
            id: 'type',
            label: 'Filtrer par nature de séance',
            value: typeFilter,
            onChange: setTypeFilter,
            options: [
              { value: 'all', label: 'Toutes natures' },
              ...Object.entries(SESSION_TYPE_META).map(([key, meta]) => ({
                value: key,
                label: meta.label,
              })),
            ],
          },
        ]}
      />

      {/* Légende : 5 niveaux d'usage + styles de bordure par statut */}
      <div className="flex flex-col gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-4 py-3 text-left sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-[var(--color-text-secondary)]">
            <span className="font-semibold text-[var(--color-text-primary)]">
              Priorités d’usage :
            </span>
            {PRIORITY_LEVELS.map((level) => (
              <span key={level.usage} className="inline-flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-xs ${level.swatchClass}`} />
                {level.rank} – {level.label}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-[var(--color-text-secondary)]">
            <span className="font-semibold text-[var(--color-text-primary)]">
              Statuts (bordure) :
            </span>
            {CALENDAR_STATUS_LEGEND.map((item) => (
              <span key={item.status} className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2.5 w-4 rounded-xs bg-[var(--color-bg-surface)] ${item.borderClass}`}
                />
                {item.label}
              </span>
            ))}
          </div>
        </div>

        {(viewMode === 'day' || viewMode === 'rooms') && (
          <div className="flex flex-wrap gap-1">
            {WEEK_DAYS.map((day) => (
              <button
                key={day.id}
                type="button"
                onClick={() => setSelectedDay(day.id)}
                className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                  selectedDay === day.id
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                    : 'border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {day.label} {day.date}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* VUE MOIS */}
      {viewMode === 'month' && (
        <section className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 py-2.5">
            <h2 className="text-xs font-semibold text-[var(--color-text-primary)]">
              {MONTH_LABEL} — Vue mensuelle synthétique
            </h2>
            <span className="text-[11px] text-[var(--color-text-secondary)]">
              {filteredMonthEvents.length} événements repérés
            </span>
          </div>
          <div className="overflow-x-auto">
            <div className="grid min-w-[700px] grid-cols-7 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-center text-[11px] font-semibold text-[var(--color-text-secondary)]">
              {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => (
                <div key={d} className="border-r border-[var(--color-border)] py-2 last:border-r-0">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid min-w-[700px] grid-cols-7 divide-x divide-y divide-[var(--color-border)]">
              {/* Décembre 2026 commence un Mardi -> 1 cellule vide le Lundi */}
              <div className="min-h-[92px] bg-[var(--color-bg-subtle)]/50 p-2" />
              {Array.from({ length: 31 }).map((_, index) => {
                const dayNum = index + 1
                const dayEvents = filteredMonthEvents.filter(
                  (ev) => ev.day === dayNum,
                )
                return (
                  <div key={dayNum} className="min-h-[92px] p-2">
                    <span className="text-[11px] font-semibold tabular-nums text-[var(--color-text-secondary)]">
                      {dayNum}
                    </span>
                    <div className="mt-1 space-y-1">
                      {dayEvents.map((ev, i) => {
                        const meta = getPriorityByUsage(
                          mapSessionToUsage(ev.type),
                        )
                        return (
                          <div
                            key={i}
                            className={`truncate rounded border border-[var(--color-border)] px-1.5 py-0.5 text-[10px] font-medium ${meta.calendarClass}`}
                            title={ev.title}
                          >
                            {ev.title}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </section>
      )}

      {/* VUE PAR SALLE (Matrice Salles x Créneaux) */}
      {viewMode === 'rooms' && (
        <div className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]">
                  <th className="w-44 px-3 py-2.5 font-semibold">
                    Salle ({WEEK_DAYS.find((d) => d.id === selectedDay)?.label})
                  </th>
                  {TIME_SLOTS.map((slot) => (
                    <th
                      key={slot}
                      className="border-l border-[var(--color-border)] px-3 py-2.5 font-semibold tabular-nums"
                    >
                      {slot}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {roomsForMatrix.map((room) => (
                  <tr key={room.id} className="align-top">
                    <td className="px-3 py-3">
                      <p className="font-mono font-semibold text-[var(--color-navy)]">
                        {room.code}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-secondary)]">
                        {room.nominalCapacity} pl. • {room.type}
                      </p>
                    </td>
                    {TIME_SLOTS.map((slot) => {
                      if (room.status === 'maintenance') {
                        return (
                          <td
                            key={slot}
                            className="border-l border-[var(--color-border)] bg-[var(--color-neutral-bg)] p-2 text-[11px] text-[var(--color-neutral)]"
                          >
                            Indisponible (maintenance)
                          </td>
                        )
                      }
                      const match = filteredSessions.find(
                        (s) =>
                          s.day === selectedDay &&
                          s.slot === slot &&
                          s.roomCode === room.code,
                      )
                      return (
                        <td
                          key={slot}
                          className="border-l border-[var(--color-border)] p-2"
                        >
                          {match ? (
                            renderSessionCard(match)
                          ) : (
                            <span className="text-[11px] text-[var(--color-text-muted)]">
                              Disponible
                            </span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VUES JOUR ET SEMAINE */}
      {(viewMode === 'week' || viewMode === 'day') &&
        (filteredSessions.length === 0 ? (
          <EmptyState
            title="Aucune séance planifiée pour ces critères"
            description="Ajustez les filtres pour afficher les créneaux académiques."
            actionLabel="Réinitialiser les filtres"
            onAction={handleReset}
          />
        ) : (
          <div className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]">
                    <th className="w-32 px-3 py-2.5 font-semibold">Créneau</th>
                    {visibleDays.map((day) => (
                      <th
                        key={day.id}
                        className="border-l border-[var(--color-border)] px-3 py-2.5 font-semibold text-[var(--color-text-primary)]"
                      >
                        {day.label}{' '}
                        <span className="font-normal text-[var(--color-text-muted)]">
                          {day.date}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {TIME_SLOTS.map((slot) => (
                    <tr key={slot} className="align-top">
                      <td className="px-3 py-3 font-medium whitespace-nowrap tabular-nums text-[var(--color-text-secondary)]">
                        {slot}
                      </td>
                      {visibleDays.map((day) => {
                        const cellSessions = filteredSessions.filter(
                          (s) => s.day === day.id && s.slot === slot,
                        )
                        return (
                          <td
                            key={`${day.id}-${slot}`}
                            className="border-l border-[var(--color-border)] p-2"
                          >
                            {cellSessions.length === 0 ? (
                              <div className="py-2 text-center text-[11px] text-[var(--color-text-muted)]">
                                —
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {cellSessions.map((ses) =>
                                  renderSessionCard(ses),
                                )}
                              </div>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}

      <Modal
        isOpen={Boolean(selectedSession)}
        onClose={() => setSelectedSession(null)}
        title={selectedSession ? selectedSession.subject : ''}
        subtitle={
          selectedSession
            ? `${selectedSession.department} • ${selectedSession.classGroup}`
            : ''
        }
      >
        {selectedSession && (
          <div className="space-y-3 text-left text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PriorityBadge usage={mapSessionToUsage(selectedSession.type)} />
              <StatusBadge
                label={selectedSession.status}
                tone={selectedSession.status === 'Bloqué' ? 'danger' : 'success'}
              />
            </div>

            <dl className="space-y-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3.5">
              <div className="flex items-center gap-2 text-[var(--color-text-primary)]">
                <Calendar className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>
                  Jour :{' '}
                  <strong>
                    {WEEK_DAYS.find((d) => d.id === selectedSession.day)?.label}{' '}
                    ({WEEK_DAYS.find((d) => d.id === selectedSession.day)?.date})
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2 text-[var(--color-text-primary)]">
                <Clock className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>
                  Horaire : <strong className="tabular-nums">{selectedSession.slot}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 text-[var(--color-text-primary)]">
                <MapPin className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>
                  Salle : <strong className="font-mono">{selectedSession.roomCode}</strong> (
                  {selectedSession.building})
                </span>
              </div>
              <div className="flex items-center gap-2 text-[var(--color-text-primary)]">
                <User className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>
                  Enseignant : <strong>{selectedSession.professor}</strong>
                </span>
              </div>
            </dl>

            <p className="text-[var(--color-text-secondary)]">
              Effectif inscrit :{' '}
              <strong className="tabular-nums text-[var(--color-text-primary)]">
                {selectedSession.studentsCount}
              </strong>{' '}
              étudiants.
            </p>
          </div>
        )}
      </Modal>
    </div>
  )
}
