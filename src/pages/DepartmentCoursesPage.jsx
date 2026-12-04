import { useCallback, useEffect, useMemo, useState } from 'react'
import { BookOpenCheck, Plus, Trash2 } from 'lucide-react'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import { FormField, SelectInput, TextInput } from '../components/ui/FormField'
import PageHeader from '../components/ui/PageHeader'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import {
  ACADEMIC_YEARS,
  assignDepartmentRoomCourse,
  DAYS_OF_WEEK,
  listDepartmentAllocations,
  listDepartmentRooms,
  listDepartmentTeachers,
  removeDepartmentRoomAllocation,
} from '../lib/api'

const DEFAULT_SPECIALTIES = [
  'Génie Logiciel',
  'Systèmes d’Information',
  'Réseaux et Systèmes',
  'Intelligence Artificielle',
  'Mathématiques Appliquées',
  'Physique Fondamentale',
  'Tronc Commun',
]

export default function DepartmentCoursesPage() {
  const { user } = useAuth()
  const [rooms, setRooms] = useState([])
  const [allocations, setAllocations] = useState([])
  const [teachers, setTeachers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  // Filtres
  const [search, setSearch] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [roomFilter, setRoomFilter] = useState('')

  // Formulaire d'affectation
  const [roomId, setRoomId] = useState('')
  const [specialty, setSpecialty] = useState(DEFAULT_SPECIALTIES[0])
  const [customSpecialty, setCustomSpecialty] = useState('')
  const [academicYear, setAcademicYear] = useState('L1')
  const [subjectName, setSubjectName] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [dayOfWeek, setDayOfWeek] = useState('')
  const [startTime, setStartTime] = useState('08:30')
  const [endTime, setEndTime] = useState('10:00')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  const loadData = useCallback(async () => {
    if (!user?.entity_id) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [roomRows, allocRows, teacherRows] = await Promise.all([
        listDepartmentRooms(user.entity_id),
        listDepartmentAllocations(user.entity_id),
        listDepartmentTeachers(),
      ])
      setRooms(roomRows)
      setAllocations(allocRows)
      setTeachers(teacherRows)
      if (!roomId && roomRows.length > 0) {
        setRoomId(String(roomRows[0].id))
      }
    } catch (err) {
      setError(err.message || 'Impossible de charger les affectations.')
    } finally {
      setLoading(false)
    }
  }, [user?.entity_id])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredAllocations = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allocations.filter((a) => {
      if (yearFilter && a.academic_year !== yearFilter) return false
      if (roomFilter && String(a.room_id) !== String(roomFilter)) return false
      if (!q) return true
      return (
        a.room_code.toLowerCase().includes(q) ||
        a.specialty.toLowerCase().includes(q) ||
        a.subject_name.toLowerCase().includes(q) ||
        a.teacher_name.toLowerCase().includes(q)
      )
    })
  }, [allocations, search, yearFilter, roomFilter])

  const handleAssign = async (event) => {
    event.preventDefault()
    setError('')
    setFeedback('')

    const chosenSpecialty =
      specialty === '__custom__' ? customSpecialty.trim() : specialty

    if (!roomId) {
      setError('Veuillez sélectionner une salle de votre département.')
      return
    }
    if (!chosenSpecialty) {
      setError('Veuillez préciser la spécialité.')
      return
    }
    if (!subjectName.trim()) {
      setError('Veuillez saisir le nom du module ou cours.')
      return
    }
    if (dayOfWeek !== '' && (!startTime || !endTime || endTime <= startTime)) {
      setError('L’heure de fin doit être postérieure à l’heure de début.')
      return
    }

    setSaving(true)
    try {
      await assignDepartmentRoomCourse({
        room_id: roomId,
        specialty: chosenSpecialty,
        academic_year: academicYear,
        subject_name: subjectName.trim(),
        teacher_id: teacherId || null,
        day_of_week: dayOfWeek,
        start_time: dayOfWeek !== '' ? startTime : null,
        end_time: dayOfWeek !== '' ? endTime : null,
      })
      setFeedback(
        `Salle affectée à ${academicYear} — ${chosenSpecialty} (${subjectName.trim()}).`,
      )
      setSubjectName('')
      setCustomSpecialty('')
      await loadData()
    } catch (err) {
      setError(err.message || 'Impossible d’enregistrer l’affectation.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    setError('')
    setFeedback('')
    setDeletingId(id)
    try {
      await removeDepartmentRoomAllocation(id)
      setFeedback('Affectation supprimée.')
      await loadData()
    } catch (err) {
      setError(err.message || 'Impossible de supprimer cette affectation.')
    } finally {
      setDeletingId(null)
    }
  }

  const dayLabel = (val) => {
    if (val === null || val === undefined || val === '') return '—'
    return DAYS_OF_WEEK.find((d) => d.value === Number(val))?.label || '—'
  }

  const columns = [
    {
      key: 'academic_year',
      label: 'Année',
      render: (a) => <StatusBadge label={a.academic_year} tone="success" />,
    },
    {
      key: 'specialty',
      label: 'Spécialité',
      render: (a) => (
        <span className="font-semibold text-[var(--color-text-primary)]">
          {a.specialty}
        </span>
      ),
    },
    {
      key: 'room_code',
      label: 'Salle',
      render: (a) => (
        <div>
          <p className="font-semibold text-[var(--color-primary)]">
            {a.room_code}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {a.building_name} • {a.room_type_label}
          </p>
        </div>
      ),
    },
    {
      key: 'subject_name',
      label: 'Module / Cours',
      render: (a) => a.subject_name,
    },
    {
      key: 'teacher_name',
      label: 'Enseignant',
      render: (a) => a.teacher_name,
    },
    {
      key: 'slot',
      label: 'Créneau',
      render: (a) =>
        a.day_of_week !== null && a.day_of_week !== undefined ? (
          <span className="tabular-nums">
            {dayLabel(a.day_of_week)} • {(a.start_time || '').slice(0, 5)}–
            {(a.end_time || '').slice(0, 5)}
          </span>
        ) : (
          <span className="text-[var(--color-text-muted)]">Non planifié</span>
        ),
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (a) => (
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={deletingId === a.id}
          onClick={() => handleDelete(a.id)}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Retirer
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Affectation des salles par spécialité et année"
        subtitle={`Attribuez les salles de votre département (${user?.department || 'Département'}) aux spécialités (L1–M2) et aux cours.`}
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

      {/* Formulaire d'affectation */}
      <form
        onSubmit={handleAssign}
        className="space-y-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-left"
      >
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Nouvelle affectation de salle
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Salle du département" htmlFor="alloc-room" required>
            <SelectInput
              id="alloc-room"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              required
            >
              <option value="">Sélectionner une salle...</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.type_label} ({r.capacity_max} pl.)
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Année d’études" htmlFor="alloc-year" required>
            <SelectInput
              id="alloc-year"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              required
            >
              {ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Spécialité" htmlFor="alloc-specialty" required>
            <SelectInput
              id="alloc-specialty"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              required
            >
              {DEFAULT_SPECIALTIES.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
              <option value="__custom__">Autre spécialité...</option>
            </SelectInput>
          </FormField>

          {specialty === '__custom__' ? (
            <FormField
              label="Nom de la spécialité"
              htmlFor="alloc-custom-specialty"
              required
            >
              <TextInput
                id="alloc-custom-specialty"
                value={customSpecialty}
                onChange={(e) => setCustomSpecialty(e.target.value)}
                placeholder="Ex. : Sécurité Informatique"
                required
              />
            </FormField>
          ) : (
            <FormField label="Module / Cours" htmlFor="alloc-subject" required>
              <TextInput
                id="alloc-subject"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="Ex. : Algorithmique avancée"
                required
              />
            </FormField>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          {specialty === '__custom__' && (
            <FormField label="Module / Cours" htmlFor="alloc-subject-2" required>
              <TextInput
                id="alloc-subject-2"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="Ex. : Algorithmique avancée"
                required
              />
            </FormField>
          )}

          <FormField label="Enseignant (optionnel)" htmlFor="alloc-teacher">
            <SelectInput
              id="alloc-teacher"
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
            >
              <option value="">Non précisé</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Jour (optionnel)" htmlFor="alloc-day">
            <SelectInput
              id="alloc-day"
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(e.target.value)}
            >
              <option value="">Sans créneau fixe</option>
              {DAYS_OF_WEEK.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </SelectInput>
          </FormField>

          {dayOfWeek !== '' && (
            <>
              <FormField label="Début" htmlFor="alloc-start">
                <TextInput
                  id="alloc-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </FormField>
              <FormField label="Fin" htmlFor="alloc-end">
                <TextInput
                  id="alloc-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </FormField>
            </>
          )}

          <div>
            <Button type="submit" variant="primary" disabled={saving || rooms.length === 0}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Enregistrement...' : 'Affecter'}
            </Button>
          </div>
        </div>
      </form>

      {/* Filtres et tableau */}
      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Rechercher par salle, spécialité, module ou enseignant..."
        hasActiveFilters={Boolean(search.trim() || yearFilter || roomFilter)}
        onReset={() => {
          setSearch('')
          setYearFilter('')
          setRoomFilter('')
        }}
      >
        <SelectInput
          aria-label="Filtrer par année"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="w-full sm:w-36"
        >
          <option value="">Toutes années</option>
          {ACADEMIC_YEARS.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </SelectInput>

        <SelectInput
          aria-label="Filtrer par salle"
          value={roomFilter}
          onChange={(e) => setRoomFilter(e.target.value)}
          className="w-full sm:w-44"
        >
          <option value="">Toutes salles</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code}
            </option>
          ))}
        </SelectInput>
      </SearchFilterBar>

      <DataTable
        columns={columns}
        rows={filteredAllocations}
        loading={loading}
        minWidthClass="min-w-[720px]"
        emptyIcon={BookOpenCheck}
        emptyTitle="Aucune affectation enregistrée"
        emptyDescription="Utilisez le formulaire ci-dessus pour attribuer les salles de votre département aux spécialités et années."
      />
    </div>
  )
}
