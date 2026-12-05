import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../ui/Button'
import { FormField, SelectInput, TextInput } from '../ui/FormField'
import Modal from '../ui/Modal'
import PriorityBadge from '../ui/PriorityBadge'
import StatusBadge from '../ui/StatusBadge'
import { useAuth } from '../../context/AuthContext'
import {
  EQUIPMENT_OPTIONS_LIST,
  getSlotOccupyingBookings,
  requestBooking,
} from '../../lib/api'
import {
  getAllowedPrioritiesForRole,
  getDefaultUsageForRole,
  getPriorityByUsage,
} from '../../lib/priorities'

function formatAlternativeSlot(startIso, endIso) {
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

export default function BookingModal({
  room,
  date,
  startTime,
  endTime,
  onClose,
  onSuccess,
}) {
  const { user } = useAuth()
  const role = user?.role
  const isStudent = role === 'etudiant'
  const isTeacher = role === 'enseignant'

  const allowedPriorities = getAllowedPrioritiesForRole(role)
  const [usage, setUsage] = useState(() => getDefaultUsageForRole(role))
  const [purpose, setPurpose] = useState('')
  const [headcount, setHeadcount] = useState(
    room ? Math.min(20, room.capacity_nominal) : 15,
  )
  const [equipment, setEquipment] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [occupyingBookings, setOccupyingBookings] = useState([])

  useEffect(() => {
    if (!room || !date || !startTime || !endTime) {
      setOccupyingBookings([])
      return undefined
    }
    let active = true
    const startIso = `${date}T${startTime}:00`
    const endIso = `${date}T${endTime}:00`
    getSlotOccupyingBookings(room.room_id, startIso, endIso, role).then((rows) => {
      if (active) setOccupyingBookings(rows)
    })
    return () => {
      active = false
    }
  }, [room, date, startTime, endTime, role])

  if (!room) return null

  const primaryOccupant = occupyingBookings[0] || null
  const primaryOccupantPriority = primaryOccupant
    ? getPriorityByUsage(primaryOccupant.usage)
    : null

  const toggleEquipment = (code) => {
    setEquipment((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    )
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (!purpose.trim()) {
      setError('Veuillez préciser l’objet de la réservation.')
      return
    }
    if (!headcount || Number(headcount) < 1) {
      setError('Veuillez saisir un effectif valide (minimum 1).')
      return
    }

    setSubmitting(true)
    try {
      const startIso = `${date}T${startTime}:00`
      const endIso = `${date}T${endTime}:00`
      const res = await requestBooking({
        room: room.room_id,
        start: startIso,
        end: endIso,
        purpose: purpose.trim(),
        usage,
        headcount: Number(headcount),
        equipment,
        idempotencyKey: `ui-${user?.id || 'anon'}-${room.room_id}-${startIso}-${Date.now()}`,
        user,
      })
      setResult({
        ...res,
        bookedRoomCode: room.code,
        bookedSlotLabel: `${date}, ${startTime}–${endTime}`,
      })
      if (
        res.status === 'en_attente' ||
        res.status === 'confirmee' ||
        res.status === 'arbitrage'
      ) {
        if (onSuccess) onSuccess()
      }
    } catch (err) {
      setError(err.message || 'Erreur lors de la demande de réservation.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleBookAlternative = async (alt) => {
    setSubmitting(true)
    setError('')
    try {
      const res = await requestBooking({
        room: alt.room_id,
        start: alt.start,
        end: alt.end,
        purpose: purpose.trim() || 'Réservation de salle',
        usage,
        headcount: Number(headcount) || 1,
        equipment,
        idempotencyKey: `alt-${user?.id || 'anon'}-${alt.room_id}-${alt.start}-${Date.now()}`,
        user,
      })
      setResult({
        ...res,
        bookedRoomCode: alt.code,
        bookedSlotLabel: formatAlternativeSlot(alt.start, alt.end),
      })
      if (
        res.status === 'en_attente' ||
        res.status === 'confirmee' ||
        res.status === 'arbitrage'
      ) {
        if (onSuccess) onSuccess()
      }
    } catch (err) {
      setError(err.message || 'Impossible de réserver cette alternative.')
    } finally {
      setSubmitting(false)
    }
  }

  const isSuccess =
    result &&
    (result.status === 'en_attente' ||
      result.status === 'confirmee' ||
      result.status === 'arbitrage')
  const isRefused =
    result &&
    (result.status === 'refuse' ||
      result.status === 'refusee' ||
      result.status === 'conflit')

  const resultStatusMeta =
    result?.status === 'confirmee'
      ? { label: 'Confirmée', tone: 'success', defaultMessage: 'Réservation confirmée.' }
      : result?.status === 'arbitrage'
        ? {
            label: 'Arbitrage',
            tone: 'warning',
            defaultMessage:
              'Créneau occupé par une réservation moins prioritaire : demande envoyée en arbitrage.',
          }
        : {
            label: 'En attente',
            tone: 'warning',
            defaultMessage:
              'Demande envoyée au responsable, en attente de validation.',
          }

  return (
    <Modal
      isOpen={Boolean(room)}
      onClose={onClose}
      title={`Réserver la salle ${room.code}`}
      subtitle={`${room.building} • ${room.floor} • ${date} de ${startTime} à ${endTime}`}
    >
      {isSuccess ? (
        <div className="space-y-4 text-left text-xs">
          <div
            className={`rounded border p-3.5 ${
              result.status === 'confirmee'
                ? 'border-[var(--color-status-success-border)] bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]'
                : 'border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge label={resultStatusMeta.label} tone={resultStatusMeta.tone} />
              <PriorityBadge usage={result.usage || usage} />
              <span className="text-[11px] font-medium">
                Référence #{result.booking_id}
              </span>
            </div>
            <p className="mt-2 text-sm font-semibold">
              {result.message || resultStatusMeta.defaultMessage}
            </p>
            <p className="mt-1">
              {result.bookedRoomCode || room.code} ({result.bookedSlotLabel || `${date}, ${startTime}–${endTime}`})
            </p>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <Link
              to={
                result?.booking_id
                  ? `/mes-reservations?highlight=${result.booking_id}`
                  : '/mes-reservations'
              }
              onClick={onClose}
            >
              <Button variant="secondary" size="sm">
                Voir dans Mes réservations
              </Button>
            </Link>
            <Button variant="primary" size="sm" onClick={onClose}>
              Fermer
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 text-left text-xs">
          {error && (
            <div
              role="alert"
              className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2 text-[var(--color-status-danger-text)]"
            >
              {error}
            </div>
          )}

          {isRefused && (
            <div className="space-y-3">
              <div
                role="alert"
                className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2.5 text-[var(--color-status-danger-text)]"
              >
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={result.status === 'conflit' ? 'Conflit' : 'Refusée'}
                    tone="danger"
                  />
                  <p className="font-semibold">
                    {result.status === 'conflit'
                      ? 'Créneau indisponible'
                      : 'Demande refusée'}
                  </p>
                </div>
                <p className="mt-1">{result.message}</p>
              </div>

              {Array.isArray(result.alternatives) &&
                result.alternatives.length > 0 && (
                  <div className="space-y-2">
                    <p className="font-semibold text-[var(--color-text-primary)]">
                      Alternatives compatibles ({result.alternatives.length}) :
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {result.alternatives.map((alt, idx) => (
                        <div
                          key={`${alt.room_id}-${alt.start}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-2.5"
                        >
                          <div>
                            <p className="font-semibold text-[var(--color-text-primary)]">
                              {alt.code}
                              {alt.building ? ` — ${alt.building}` : ''}
                              {alt.floor ? ` (${alt.floor})` : ''}
                            </p>
                            <p className="text-[11px] tabular-nums text-[var(--color-text-secondary)]">
                              {alt.kind === 'autre_salle'
                                ? 'Autre salle libre sur ce créneau'
                                : 'Autre créneau disponible'}{' '}
                              • {formatAlternativeSlot(alt.start, alt.end)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={submitting}
                            onClick={() => handleBookAlternative(alt)}
                          >
                            Réserver
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          )}

          {/* Créneau pré-rempli en lecture seule */}
          <dl className="grid grid-cols-2 gap-2 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
            <div>
              <dt className="text-[11px] text-[var(--color-text-muted)]">Salle</dt>
              <dd className="font-semibold text-[var(--color-text-primary)]">
                {room.code} (max {room.capacity_max} pl.)
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[var(--color-text-muted)]">
                Créneau
              </dt>
              <dd className="font-semibold tabular-nums text-[var(--color-text-primary)]">
                {date} • {startTime}–{endTime}
              </dd>
            </div>
          </dl>

          {(room.availability === 'occupe' || occupyingBookings.length > 0) && (
            <div
              role="note"
              className="rounded border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] px-3 py-2.5 text-[var(--color-status-warning-text)]"
            >
              <div className="flex flex-wrap items-center gap-2">
                {!isStudent && primaryOccupant && (
                  <PriorityBadge usage={primaryOccupant.usage} />
                )}
                <p className="font-medium">
                  {isStudent
                    ? 'Ce créneau est déjà occupé : la soumission proposera des alternatives compatibles.'
                    : primaryOccupantPriority
                      ? `Ce créneau est déjà réservé (priorité ${primaryOccupantPriority.rank} – ${primaryOccupantPriority.label.toLowerCase()}). Une demande de priorité supérieure sera soumise à arbitrage.`
                      : 'Ce créneau est déjà réservé. Une demande de priorité supérieure sera soumise à arbitrage.'}
                </p>
              </div>
            </div>
          )}

          {isStudent ? (
            <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2">
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Type d’usage
              </p>
              <p className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                Usage libre
              </p>
            </div>
          ) : (
            <FormField
              label="Type d’usage et priorité"
              htmlFor="bk-usage"
              required
            >
              <SelectInput
                id="bk-usage"
                value={usage}
                onChange={(e) => setUsage(e.target.value)}
              >
                {allowedPriorities.map((level) => (
                  <option key={level.usage} value={level.usage}>
                    {isTeacher ? level.teacherOptionLabel : level.optionLabel}
                  </option>
                ))}
              </SelectInput>
              <p className="pt-0.5 text-[11px] text-[var(--color-text-muted)]">
                Une demande plus prioritaire sur un créneau déjà occupé est envoyée en arbitrage au chef de département.
              </p>
            </FormField>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Objet" htmlFor="bk-purpose" required>
              <TextInput
                id="bk-purpose"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Ex. : Révision projet de fin d’études"
                required
              />
            </FormField>

            <FormField
              label="Effectif"
              htmlFor="bk-headcount"
              required
              error={
                Number(headcount) > room.capacity_max
                  ? `Dépasse la capacité max (${room.capacity_max} pl.) : la demande sera refusée avec proposition d’alternatives.`
                  : undefined
              }
            >
              <TextInput
                id="bk-headcount"
                type="number"
                min={1}
                value={headcount}
                onChange={(e) => setHeadcount(e.target.value)}
                required
              />
            </FormField>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-xs font-medium text-[var(--color-text-primary)]">
              Équipements requis
            </legend>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {EQUIPMENT_OPTIONS_LIST.map((eq) => (
                <label
                  key={eq.value}
                  className="flex cursor-pointer items-center gap-2 rounded border border-[var(--color-border)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
                >
                  <input
                    type="checkbox"
                    checked={equipment.includes(eq.value)}
                    onChange={() => toggleEquipment(eq.value)}
                    className="accent-[var(--color-primary)]"
                  />
                  <span>{eq.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-3">
            <Button variant="secondary" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Envoi...' : 'Confirmer la demande'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
