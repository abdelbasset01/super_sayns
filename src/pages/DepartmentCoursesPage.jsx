import { useCallback, useEffect, useMemo, useState } from 'react'
import { BookOpenCheck, CalendarPlus, Trash2 } from 'lucide-react'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import { FormField, SelectInput, TextInput } from '../components/ui/FormField'
import PageHeader from '../components/ui/PageHeader'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import {
  cancelBooking,
  chefAssignCourse,
  EQUIPMENT_OPTIONS_LIST,
  listDepartmentTeachers,
  listDepartmentWeekBookings,
  listRoomsForAssignment,
} from '../lib/api'
import { getPriorityByUsage } from '../lib/priorities'

function getDefaultDate() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function toIso(date, time) {
  if (!date || !time) return null
  return `${date}T${time}:00`
}

function formatSlot(startIso, endIso) {
  if (!startIso || !endIso) return '-'
  const s = new Date(startIso)
  const e = new Date(endIso)
  const datePart = s.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const st = s.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const et = e.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return `${datePart} ${st}–${et}`
}

function formatAltSlot(startIso, endIso) {
  const s = new Date(startIso)
  const e = new Date(endIso)
  const datePart = s.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const st = s.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const et = e.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return `${datePart} · ${st}–${et}`
}

const STATUS_META = {
  confirmee: { label: 'Confirmée', tone: 'success' },
  en_attente: { label: 'En attente', tone: 'warning' },
  arbitrage: { label: 'Arbitrage', tone: 'warning' },
  refusee: { label: 'Refusée', tone: 'danger' },
  annulee: { label: 'Annulée', tone: 'neutral' },
  deplacee: { label: 'Déplacée', tone: 'danger' },
}

export default function DepartmentCoursesPage() {
  const { user } = useAuth()
  const [teachers, setTeachers] = useState([])
  const [rooms, setRooms] = useState([])
  const [weekBookings, setWeekBookings] = useState([])
  const [loadingRooms, setLoadingRooms] = useState(false)
  const [loadingWeek, setLoadingWeek] = useState(true)
  const [saving, setSaving] = useState(false)
  const [cancellingId, setCancellingId] = useState(null)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [result, setResult] = useState(null)

  // form
  const [teacherId, setTeacherId] = useState('')
  const [matiere, setMatiere] = useState('')
  const [groupe, setGroupe] = useState('')
  const [date, setDate] = useState(getDefaultDate)
  const [startTime, setStartTime] = useState('08:00')
  const [endTime, setEndTime] = useState('09:30')
  const [headcount, setHeadcount] = useState('30')
  const [equipment, setEquipment] = useState([])
  const [selectedRoomId, setSelectedRoomId] = useState(null)

  // filters for week table
  const [search, setSearch] = useState('')

  const loadTeachers = useCallback(async () => {
    try {
      const rows = await listDepartmentTeachers()
      setTeachers(rows)
      setTeacherId((prev) => prev || (rows.length > 0 ? String(rows[0].id) : ''))
    } catch (err) {
      setError(err.message || 'Impossible de charger les enseignants.')
    }
  }, [])

  const loadWeek = useCallback(async () => {
    setLoadingWeek(true)
    try {
      const rows = await listDepartmentWeekBookings()
      // show only bookings related to this chef's department (teacher in dept or room in dept)
      const scoped = rows.filter(
        (b) => String(b.teacher_entity_id) === String(user?.entity_id) || String(b.room_entity_id) === String(user?.entity_id),
      )
      setWeekBookings(scoped)
    } catch (err) {
      // non-blocking
      console.warn(err)
      setWeekBookings([])
    } finally {
      setLoadingWeek(false)
    }
  }, [user?.entity_id])

  useEffect(() => { loadTeachers() }, [loadTeachers])
  useEffect(() => { loadWeek() }, [loadWeek])

  const slotReady = Boolean(date && startTime && endTime && endTime > startTime)

  const refreshRooms = useCallback(async () => {
    if (!slotReady) { setRooms([]); return }
    setLoadingRooms(true)
    try {
      const rows = await listRoomsForAssignment({
        start: toIso(date, startTime),
        end: toIso(date, endTime),
        headcount: headcount ? Number(headcount) : null,
        equipment,
      })
      setRooms(rows)
      // keep selection only if still free/compatible
      setSelectedRoomId((prev) => {
        if (!prev) return null
        const still = rows.find((r) => Number(r.room_id) === Number(prev))
        if (still && still.availability === 'libre' && (Number(headcount) <= still.capacity_max) && equipment.every((eq) => (still.equipment||[]).includes(eq))) return prev
        return null
      })
    } catch (err) {
      setError(err.message || 'Impossible de charger les salles.')
      setRooms([])
    } finally {
      setLoadingRooms(false)
    }
  }, [slotReady, date, startTime, endTime, headcount, equipment])

  useEffect(() => {
    const t = setTimeout(() => { refreshRooms() }, 200)
    return () => clearTimeout(t)
  }, [refreshRooms])

  const toggleEquipment = (code) => {
    setEquipment((prev) => prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code])
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setFeedback('')
    setResult(null)

    if (!teacherId) { setError('Veuillez sélectionner un enseignant.'); return }
    if (!matiere.trim()) { setError('Veuillez saisir la matière.'); return }
    if (!groupe.trim()) { setError('Veuillez saisir le groupe / la section.'); return }
    if (!slotReady) { setError('Veuillez renseigner une date et un créneau valide.'); return }
    if (!headcount || Number(headcount) < 1) { setError('Effectif invalide.'); return }
    if (!selectedRoomId) { setError('Veuillez sélectionner une salle disponible.'); return }

    setSaving(true)
    try {
      const res = await chefAssignCourse({
        teacherId,
        roomId: selectedRoomId,
        start: toIso(date, startTime),
        end: toIso(date, endTime),
        purpose: `${matiere.trim()} | ${groupe.trim()}`,
        headcount: Number(headcount),
        equipment,
      })
      setResult(res)
      if (res?.status === 'confirmee') {
        setFeedback(res.message || 'Cours affecté et confirmé.')
        setMatiere('')
        setGroupe('')
        await Promise.all([loadWeek(), refreshRooms()])
      } else if (res?.status === 'arbitrage') {
        setFeedback(res.message || "Demande envoyée en arbitrage.")
        await Promise.all([loadWeek(), refreshRooms()])
      } else {
        // refuse/conflit: keep form so user can pick alternative
        setError(res?.message || 'Affectation refusée.')
        await refreshRooms()
      }
    } catch (err) {
      setError(err.message || "Impossible d'affecter le cours.")
    } finally {
      setSaving(false)
    }
  }

  const handlePickAlternative = (alt) => {
    if (!alt) return
    if (alt.code) {
      const match = rooms.find((r) => r.code === alt.code)
      if (match && match.availability === 'libre') {
        setSelectedRoomId(Number(match.room_id))
      }
    }
    if (alt.start && alt.end) {
      const s = new Date(alt.start)
      const e = new Date(alt.end)
      const pad = (n) => String(n).padStart(2, '0')
      const d = `${s.getFullYear()}-${pad(s.getMonth()+1)}-${pad(s.getDate())}`
      const st = `${pad(s.getHours())}:${pad(s.getMinutes())}`
      const et = `${pad(e.getHours())}:${pad(e.getMinutes())}`
      setDate(d); setStartTime(st); setEndTime(et)
      // also preselect room if present
      if (alt.room_id) setSelectedRoomId(Number(alt.room_id))
    }
    setResult(null)
    setError('')
    setFeedback("Alternative appliquée. Vérifiez puis confirmez l'affectation.")
  }

  const handleCancel = async (bookingId) => {
    if (!bookingId) return
    setError(''); setFeedback('')
    setCancellingId(bookingId)
    try {
      await cancelBooking(bookingId, 'Annulée par le chef de département')
      setFeedback('Cours annulé.')
      await Promise.all([loadWeek(), refreshRooms()])
    } catch (err) {
      setError(err.message || "Impossible d'annuler ce cours.")
    } finally {
      setCancellingId(null)
    }
  }

  const filteredWeek = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return weekBookings
    return weekBookings.filter((b) =>
      (b.teacher_name||'').toLowerCase().includes(q) ||
      (b.matiere||'').toLowerCase().includes(q) ||
      (b.groupe||'').toLowerCase().includes(q) ||
      (b.room_code||'').toLowerCase().includes(q)
    )
  }, [weekBookings, search])

  const columns = [
    { key: 'teacher_name', label: 'Enseignant', render: (b) => <span className="font-medium text-[var(--color-text-primary)]">{b.teacher_name}</span> },
    { key: 'matiere', label: 'Matière', render: (b) => b.matiere },
    { key: 'groupe', label: 'Groupe / Section', render: (b) => b.groupe },
    { key: 'room_code', label: 'Salle', render: (b) => <span className="font-semibold text-[var(--color-primary)]">{b.room_code}</span> },
    { key: 'slot', label: 'Date & horaire', render: (b) => <span className="tabular-nums whitespace-nowrap">{formatSlot(b.start_at, b.end_at)}</span> },
    { key: 'status', label: 'Statut', render: (b) => { const m = STATUS_META[b.status] || {label:b.status, tone:'neutral'}; return <StatusBadge label={m.label} tone={m.tone} /> } },
    { key: 'actions', label: 'Action', align: 'right', render: (b) => {
      const canCancel = b.status === 'confirmee' || b.status === 'en_attente' || b.status === 'arbitrage'
      if (!canCancel) return <span className="text-[11px] text-[var(--color-text-muted)]">—</span>
      return <Button type="button" variant="danger" size="sm" disabled={cancellingId === b.id} onClick={() => handleCancel(b.id)}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />{cancellingId === b.id ? 'Annulation...' : 'Annuler'}</Button>
    }},
  ]

  const selectedRoom = rooms.find((r) => Number(r.room_id) === Number(selectedRoomId))

  return (
    <div className="space-y-5">
      <PageHeader
        title="Affectation des cours"
        subtitle={`Affectez un cours à un enseignant de votre département (${user?.department || 'Département'}). La réservation est créée au nom de l'enseignant.`}
      />

      {feedback && (
        <div role="status" className="rounded border border-[var(--color-status-success-border)] bg-[var(--color-status-success-bg)] px-4 py-2.5 text-xs font-medium text-[var(--color-status-success-text)]">
          {feedback}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-4 py-2.5 text-xs text-[var(--color-status-danger-text)]">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-left">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">Nouvelle affectation</h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Enseignant" htmlFor="aff-teacher" required>
            <SelectInput id="aff-teacher" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} required>
              <option value="">Sélectionner un enseignant...</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.full_name}{t.email ? ` (${t.email})` : ''}</option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Matière" htmlFor="aff-matiere" required>
            <TextInput id="aff-matiere" value={matiere} onChange={(e) => setMatiere(e.target.value)} placeholder="Ex. : Algorithmique" required />
          </FormField>

          <FormField label="Groupe / Section" htmlFor="aff-groupe" required>
            <TextInput id="aff-groupe" value={groupe} onChange={(e) => setGroupe(e.target.value)} placeholder="Ex. : L2 G1" required />
          </FormField>

          <FormField label="Effectif" htmlFor="aff-headcount" required>
            <TextInput id="aff-headcount" type="number" min={1} value={headcount} onChange={(e) => setHeadcount(e.target.value)} required />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Date" htmlFor="aff-date" required>
            <TextInput id="aff-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </FormField>
          <FormField label="Heure de début" htmlFor="aff-start" required>
            <TextInput id="aff-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
          </FormField>
          <FormField label="Heure de fin" htmlFor="aff-end" required error={startTime && endTime && endTime <= startTime ? 'Doit être après le début' : undefined}>
            <TextInput id="aff-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
          </FormField>
          <div className="flex items-end">
            <p className="text-[11px] text-[var(--color-text-muted)]">Type d'usage : <span className="font-semibold text-[var(--color-text-primary)]">Cours (priorité 1)</span></p>
          </div>
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-medium text-[var(--color-text-primary)]">Équipements requis</legend>
          <div className="flex flex-wrap gap-2">
            {EQUIPMENT_OPTIONS_LIST.map((eq) => (
              <label key={eq.value} className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]">
                <input type="checkbox" checked={equipment.includes(eq.value)} onChange={() => toggleEquipment(eq.value)} className="accent-[var(--color-primary)]" />
                <span>{eq.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {/* Available rooms */}
        <div className="space-y-2 border-t border-[var(--color-border)] pt-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">Salles disponibles sur ce créneau</h3>
            {loadingRooms && <span className="text-[11px] text-[var(--color-text-muted)]">Chargement...</span>}
          </div>
          {!slotReady ? (
            <p className="text-xs text-[var(--color-text-secondary)]">Renseignez la date et les heures pour afficher les salles disponibles.</p>
          ) : rooms.length === 0 && !loadingRooms ? (
            <p className="text-xs text-[var(--color-text-secondary)]">Aucune salle trouvée pour ce périmètre.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((room) => {
                const isFree = room.availability === 'libre'
                const capOk = !headcount || Number(headcount) <= Number(room.capacity_max)
                const eqOk = equipment.every((eq) => (room.equipment || []).includes(eq))
                const selectable = isFree && capOk && eqOk
                const isSelected = Number(selectedRoomId) === Number(room.room_id)
                const conflictPriority = room.conflict_usage ? getPriorityByUsage(room.conflict_usage) : null
                let reason = ''
                if (room.availability === 'maintenance') reason = 'En maintenance'
                else if (room.availability === 'occupe') {
                  reason = `Occupée (${conflictPriority ? conflictPriority.label : room.conflict_usage || 'réservation'}${room.conflict_priority_rank ? `, priorité ${room.conflict_priority_rank}` : ''})`
                } else if (!capOk) reason = `Capacité insuffisante (max ${room.capacity_max})`
                else if (!eqOk) reason = 'Équipements manquants'

                return (
                  <button
                    key={room.room_id}
                    type="button"
                    disabled={!selectable}
                    onClick={() => selectable && setSelectedRoomId(Number(room.room_id))}
                    className={`rounded border p-3 text-left transition-colors ${isSelected ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] ring-1 ring-[var(--color-primary)]' : selectable ? 'border-[var(--color-status-success-border)] bg-[var(--color-status-success-bg)]/40 hover:bg-[var(--color-status-success-bg)]' : 'border-[var(--color-border)] bg-[var(--color-bg-subtle)] opacity-70 cursor-not-allowed'}`}
                    title={selectable ? 'Cliquer pour sélectionner cette salle' : reason}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[var(--color-text-primary)]">{room.code}</p>
                        <p className="text-[11px] text-[var(--color-text-secondary)]">{room.building} · {room.level === 0 ? 'RDC' : `Niveau ${room.level}`}</p>
                      </div>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${isFree && capOk && eqOk ? 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]' : 'bg-[var(--color-bg-muted,#eee)] text-[var(--color-text-secondary)]'}`}>
                        {isFree ? (capOk && eqOk ? 'Libre' : 'Incompatible') : room.availability === 'maintenance' ? 'Maintenance' : 'Occupée'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] tabular-nums text-[var(--color-text-secondary)]">Capacité {room.capacity_nominal} (max {room.capacity_max})</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">{room.entity_kind === 'faculte' ? 'Usage commun (faculté)' : (room.entity_name || 'Département')}</p>
                    {reason && !selectable && (
                      <p className="mt-1 text-[11px] font-medium text-[var(--color-status-danger-text)]">{reason}</p>
                    )}
                    {isSelected && <p className="mt-1 text-[11px] font-semibold text-[var(--color-primary)]">Salle sélectionnée</p>}
                  </button>
                )
              })}
            </div>
          )}
          {selectedRoom && (
            <p className="text-[11px] text-[var(--color-text-secondary)]">Salle sélectionnée : <span className="font-semibold text-[var(--color-text-primary)]">{selectedRoom.code}</span> ({selectedRoom.building})</p>
          )}
        </div>

        {/* Result / alternatives */}
        {result && (result.status === 'refuse' || result.status === 'conflit') && Array.isArray(result.alternatives) && result.alternatives.length > 0 && (
          <div className="space-y-2 rounded border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] p-3">
            <p className="text-xs font-semibold text-[var(--color-status-warning-text)]">Alternatives proposées (cliquez pour appliquer) :</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {result.alternatives.map((alt, idx) => (
                <button key={`${alt.room_id}-${alt.start}-${idx}`} type="button" onClick={() => handlePickAlternative(alt)} className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-2 text-left text-xs hover:bg-[var(--color-bg-hover)]">
                  <p className="font-semibold text-[var(--color-text-primary)]">{alt.code}{alt.building ? ` — ${alt.building}` : ''}</p>
                  <p className="text-[11px] tabular-nums text-[var(--color-text-secondary)]">{alt.kind === 'autre_salle' ? 'Autre salle, même créneau' : 'Même salle, autre créneau'} · {formatAltSlot(alt.start, alt.end)}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border)] pt-3">
          <Button type="submit" variant="primary" disabled={saving || !slotReady || !selectedRoomId}>
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Affectation...' : 'Affecter le cours'}
          </Button>
        </div>
      </form>

      {/* Weekly table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">Cours affectés cette semaine</h2>
            <p className="text-[11px] text-[var(--color-text-secondary)]">Réservations de type cours pour votre département (semaine en cours).</p>
          </div>
        </div>

        <SearchFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Rechercher par enseignant, matière, groupe ou salle..."
          hasActiveFilters={Boolean(search.trim())}
          onReset={() => setSearch('')}
        />

        <DataTable
          columns={columns}
          rows={filteredWeek}
          loading={loadingWeek}
          minWidthClass="min-w-[760px]"
          emptyIcon={BookOpenCheck}
          emptyTitle="Aucun cours affecté cette semaine"
          emptyDescription="Les affectations de cours de la semaine apparaîtront ici."
        />
      </div>
    </div>
  )
}
