import { useEffect, useMemo, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import frLocale from '@fullcalendar/core/locales/fr'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import listPlugin from '@fullcalendar/list'
import timeGridPlugin from '@fullcalendar/timegrid'
import { AlertTriangle } from 'lucide-react'
import CalendarEventDrawer from '../components/calendar/CalendarEventDrawer'
import CalendarFilterBar from '../components/calendar/CalendarFilterBar'
import CalendarLegend from '../components/calendar/CalendarLegend'
import Button from '../components/ui/Button'
import PageHeader from '../components/ui/PageHeader'
import { useAuth } from '../context/AuthContext'
import {
  getCalendarBookings,
  listCalendarFilters,
  supabase,
} from '../lib/api'
import '../styles/calendar.css'

export default function CalendarPage() {
  const { user } = useAuth()
  const calendarRef = useRef(null)

  const defaultEntityId =
    user?.role === 'chef_departement' && user?.entity_id
      ? String(user.entity_id)
      : ''

  const [initialView] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'timeGridDay'
      : 'timeGridWeek',
  )

  // Référentiels des filtres
  const [filterMeta, setFilterMeta] = useState({
    buildings: [],
    entities: [],
    rooms: [],
  })

  // Valeurs de filtres
  const [facultyId, setFacultyId] = useState('')
  const [buildingId, setBuildingId] = useState('')
  const [roomId, setRoomId] = useState('')
  const [entityId, setEntityId] = useState(defaultEntityId)
  const [searchPurpose, setSearchPurpose] = useState('')
  const [onlyMine, setOnlyMine] = useState(false)
  const [includeCancelled, setIncludeCancelled] = useState(false)

  const isRectorat = user?.role === 'rectorat'
  const faculties = useMemo(
    () => filterMeta.entities.filter((e) => e.kind === 'faculte'),
    [filterMeta.entities],
  )
  const scopedBuildings = useMemo(
    () =>
      facultyId
        ? filterMeta.buildings.filter(
            (b) => String(b.faculty_id) === String(facultyId),
          )
        : filterMeta.buildings,
    [filterMeta.buildings, facultyId],
  )
  const scopedEntities = useMemo(
    () =>
      facultyId
        ? filterMeta.entities.filter(
            (e) =>
              String(e.id) === String(facultyId) ||
              String(e.parent_id) === String(facultyId),
          )
        : filterMeta.entities,
    [filterMeta.entities, facultyId],
  )
  const scopedRooms = useMemo(() => {
    if (!facultyId) return filterMeta.rooms
    const bIds = new Set(scopedBuildings.map((b) => String(b.id)))
    return filterMeta.rooms.filter((r) => bIds.has(String(r.building_id)))
  }, [filterMeta.rooms, scopedBuildings, facultyId])

  // Plage visible, réservations, états
  const [visibleRange, setVisibleRange] = useState(null)
  const [bookingsState, setBookingsState] = useState({
    loadedKey: null,
    rows: [],
  })
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [isLive, setIsLive] = useState(false)
  const [selectedBooking, setSelectedBooking] = useState(null)

  const requestKey = visibleRange?.from
    ? `${visibleRange.from}|${visibleRange.to}|${facultyId}|${roomId}|${buildingId}|${entityId}|${includeCancelled}|${reloadTick}`
    : null

  const loading = Boolean(requestKey && bookingsState.loadedKey !== requestKey)
  const bookings = bookingsState.rows

  // Chargement des référentiels (bâtiments, entités, salles)
  useEffect(() => {
    let active = true
    listCalendarFilters()
      .then((meta) => {
        if (active) setFilterMeta(meta)
      })
      .catch((err) => {
        if (active) {
          setError(
            err.message || 'Impossible de charger les filtres du calendrier.',
          )
        }
      })
    return () => {
      active = false
    }
  }, [])

  // Chargement des réservations pour la plage visible uniquement
  useEffect(() => {
    if (!visibleRange?.from || !visibleRange?.to || !requestKey) return undefined
    let active = true

    getCalendarBookings({
      from: visibleRange.from,
      to: visibleRange.to,
      roomIds: roomId ? [Number(roomId)] : null,
      buildingId: buildingId ? Number(buildingId) : null,
      entityId: entityId ? Number(entityId) : null,
      facultyId: facultyId ? Number(facultyId) : null,
      includeCancelled,
    })
      .then((rows) => {
        if (!active) return
        setError('')
        setBookingsState({ loadedKey: requestKey, rows })
      })
      .catch((err) => {
        if (!active) return
        setError(
          err.message || 'Impossible de charger les réservations du calendrier.',
        )
        setBookingsState((prev) => ({ ...prev, loadedKey: requestKey }))
      })

    return () => {
      active = false
    }
  }, [
    requestKey,
    visibleRange,
    facultyId,
    roomId,
    buildingId,
    entityId,
    includeCancelled,
  ])

  // Abonnement Supabase Realtime sur la table bookings
  useEffect(() => {
    const channel = supabase
      .channel('calendar-bookings-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        () => {
          setReloadTick((t) => t + 1)
        },
      )
      .subscribe((status) => {
        setIsLive(status === 'SUBSCRIBED')
      })

    return () => {
      setIsLive(false)
      supabase.removeChannel(channel)
    }
  }, [])

  const filteredBookings = useMemo(() => {
    const query = searchPurpose.trim().toLowerCase()
    return bookings.filter((b) => {
      if (onlyMine && b.requester_id !== user?.id) return false
      if (query) {
        const canSee =
          b.requester_id === user?.id ||
          user?.role === 'ats' ||
          user?.role === 'rectorat' ||
          (user?.role === 'chef_departement' &&
            b.entity_id === user?.entity_id)
        const searchable = canSee
          ? `${b.purpose} ${b.room_code}`.toLowerCase()
          : b.room_code.toLowerCase()
        if (!searchable.includes(query)) return false
      }
      return true
    })
  }, [bookings, searchPurpose, onlyMine, user])

  const calendarEvents = useMemo(
    () =>
      filteredBookings.map((b) => ({
        id: String(b.id),
        title: b.purpose || b.room_code,
        start: b.start_at,
        end: b.end_at,
        classNames: [`fc-usage-${b.usage}`, `fc-status-${b.status}`],
        extendedProps: { booking: b },
      })),
    [filteredBookings],
  )

  const handleResetFilters = () => {
    setFacultyId('')
    setBuildingId('')
    setRoomId('')
    setEntityId(defaultEntityId)
    setSearchPurpose('')
    setOnlyMine(false)
    setIncludeCancelled(false)
  }

  const renderEventContent = (eventInfo) => {
    const b = eventInfo.event.extendedProps.booking
    const canViewDetails =
      b.requester_id === user?.id ||
      user?.role === 'ats' ||
      user?.role === 'rectorat' ||
      (user?.role === 'chef_departement' && b.entity_id === user?.entity_id)

    const displayLabel = canViewDetails ? b.purpose || 'Réservation' : 'Occupé'

    return (
      <div className="min-w-0 overflow-hidden text-left leading-tight">
        <div className="flex items-center justify-between gap-1">
          <span className="truncate font-semibold">{b.room_code}</span>
          <span className="flex shrink-0 items-center gap-1">
            {b.status === 'arbitrage' && (
              <span className="rounded border border-current/40 bg-white/80 px-1 text-[9px] font-semibold">
                Arbitrage
              </span>
            )}
            {b.flagged && (
              <AlertTriangle
                className="h-3 w-3 shrink-0"
                aria-label="Réservation impactée par une maintenance"
              />
            )}
          </span>
        </div>
        <p className="truncate text-[11px]">{displayLabel}</p>
        {eventInfo.timeText && (
          <p className="truncate text-[10px] tabular-nums opacity-85">
            {eventInfo.timeText}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Calendrier"
        subtitle="Occupation des salles en temps réel sur la plage affichée."
        actions={
          <div
            className="inline-flex items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2.5 py-1 text-xs text-[var(--color-text-secondary)]"
            role="status"
            aria-live="polite"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                isLive
                  ? 'bg-[var(--color-primary)]'
                  : 'bg-[var(--color-text-muted)]'
              }`}
            />
            <span>{isLive ? 'En direct' : 'Hors ligne'}</span>
          </div>
        }
      />

      <CalendarFilterBar
        buildings={scopedBuildings}
        entities={scopedEntities}
        rooms={scopedRooms}
        isRectorat={isRectorat}
        faculties={faculties}
        facultyId={facultyId}
        onFacultyChange={(val) => {
          setFacultyId(val)
          setEntityId('')
        }}
        buildingId={buildingId}
        onBuildingChange={setBuildingId}
        roomId={roomId}
        onRoomChange={setRoomId}
        entityId={entityId}
        onEntityChange={setEntityId}
        searchPurpose={searchPurpose}
        onSearchPurposeChange={setSearchPurpose}
        onlyMine={onlyMine}
        onOnlyMineChange={setOnlyMine}
        includeCancelled={includeCancelled}
        onIncludeCancelledChange={setIncludeCancelled}
        onReset={handleResetFilters}
      />

      <CalendarLegend />

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3.5 py-2.5 text-left text-xs text-[var(--color-status-danger-text)]"
        >
          <span>{error}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setReloadTick((t) => t + 1)}
          >
            Réessayer
          </Button>
        </div>
      )}

      {/* Squelette de chargement */}
      {loading && (
        <div
          role="status"
          aria-label="Chargement du calendrier"
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4"
        >
          <div className="space-y-2">
            <div className="h-4 w-48 rounded bg-[var(--color-border)]" />
            <div className="h-3 w-full rounded bg-[var(--color-bg-subtle)]" />
            <div className="h-3 w-5/6 rounded bg-[var(--color-bg-subtle)]" />
          </div>
        </div>
      )}

      {/* Calendrier FullCalendar */}
      <div className="unispace-calendar overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 sm:p-4">
        <FullCalendar
          ref={calendarRef}
          plugins={[
            dayGridPlugin,
            timeGridPlugin,
            listPlugin,
            interactionPlugin,
          ]}
          locale={frLocale}
          firstDay={1}
          initialView={initialView}
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'timeGridDay,timeGridWeek,dayGridMonth,listWeek',
          }}
          buttonText={{
            today: "Aujourd'hui",
            day: 'Jour',
            week: 'Semaine',
            month: 'Mois',
            list: 'Liste',
          }}
          slotMinTime="07:00:00"
          slotMaxTime="20:00:00"
          slotDuration="00:30:00"
          allDaySlot={false}
          nowIndicator={true}
          height="auto"
          events={calendarEvents}
          eventContent={renderEventContent}
          datesSet={(arg) => {
            setVisibleRange((prev) => {
              if (prev?.from === arg.startStr && prev?.to === arg.endStr) {
                return prev
              }
              return { from: arg.startStr, to: arg.endStr }
            })
          }}
          eventClick={(info) => {
            setSelectedBooking(info.event.extendedProps.booking)
          }}
        />

        {!loading && !error && calendarEvents.length === 0 && (
          <p className="mt-3 border-t border-[var(--color-border)] pt-3 text-left text-xs text-[var(--color-text-secondary)]">
            Aucune réservation sur cette période
          </p>
        )}
      </div>

      <CalendarEventDrawer
        booking={selectedBooking}
        user={user}
        onClose={() => setSelectedBooking(null)}
      />
    </div>
  )
}
