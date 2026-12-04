import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Camera, ImagePlus, Trash2 } from 'lucide-react'
import RoomSearchSelect from '../components/breakdown/RoomSearchSelect'
import TicketDetailDrawer from '../components/breakdown/TicketDetailDrawer'
import Button from '../components/ui/Button'
import EmptyState from '../components/ui/EmptyState'
import { FormField, SelectInput, TextareaInput } from '../components/ui/FormField'
import PageHeader from '../components/ui/PageHeader'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import {
  getBreakdownRooms,
  getMaintenanceCategories,
  getMyBreakdownReports,
  reportBreakdown,
  uploadBreakdownPhotos,
} from '../lib/api'
import { compressImageFile } from '../lib/imageCompression'
import {
  URGENCY_RESPONSE_LABEL,
  dueState,
  formatDueAt,
  isGlassHazardCategory,
  previewTicketPriority,
  urgencyLabel,
  urgencyTone,
} from '../lib/ticketPriority'

const MAX_PHOTOS = 3
const MIN_DESCRIPTION_LENGTH = 10

const STATUS_TONE = {
  Signalé: 'warning',
  Planifié: 'neutral',
  'En cours': 'warning',
  Résolu: 'success',
}

export default function ReportBreakdownPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const prefilledRoomId = searchParams.get('room') || ''

  const [rooms, setRooms] = useState([])
  const [categories, setCategories] = useState([])
  const [myTickets, setMyTickets] = useState([])
  const [loadingTickets, setLoadingTickets] = useState(true)

  // État du formulaire
  const [selectedRoomId, setSelectedRoomId] = useState(prefilledRoomId)
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [description, setDescription] = useState('')
  const [safetyHazard, setSafetyHazard] = useState(false)
  const [photos, setPhotos] = useState([])
  const [compressing, setCompressing] = useState(false)

  // Validation & soumission
  const [fieldErrors, setFieldErrors] = useState({})
  const [photoError, setPhotoError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(null)

  // Confirmation & panneau latéral
  const [confirmedTicket, setConfirmedTicket] = useState(null)
  const [activeTicket, setActiveTicket] = useState(null)

  const submittingRef = useRef(false)
  const idempotencyKeyRef = useRef(null)
  const cameraInputRef = useRef(null)
  const galleryInputRef = useRef(null)

  useEffect(() => {
    let active = true
    Promise.all([
      getBreakdownRooms(),
      getMaintenanceCategories(),
      getMyBreakdownReports(user),
    ]).then(([roomRows, catRows, ticketRows]) => {
      if (!active) return
      setRooms(roomRows)
      setCategories(catRows)
      setMyTickets(ticketRows)
      setLoadingTickets(false)
    })
    return () => {
      active = false
    }
  }, [user])

  const handleFilesSelected = async (event) => {
    const rawFiles = Array.from(event.target.files || [])
    event.target.value = ''
    if (rawFiles.length === 0) return

    setPhotoError('')

    const remaining = MAX_PHOTOS - photos.length
    if (remaining <= 0) {
      setPhotoError(`Maximum ${MAX_PHOTOS} photos autorisées par signalement.`)
      return
    }

    const filesToProcess = rawFiles.slice(0, remaining)
    if (rawFiles.length > remaining) {
      setPhotoError(
        `Seules ${remaining} photo${remaining > 1 ? 's' : ''} supplémentaire${remaining > 1 ? 's' : ''} ont été retenues (maximum ${MAX_PHOTOS}).`,
      )
    }

    setCompressing(true)
    try {
      const compressedList = []
      for (const file of filesToProcess) {
        if (!file.type || !file.type.startsWith('image/')) {
          throw new Error(
            `Le fichier « ${file.name} » a été refusé : seules les images sont acceptées.`,
          )
        }
        const compressed = await compressImageFile(file)
        compressedList.push(compressed)
      }
      setPhotos((prev) => [...prev, ...compressedList])
    } catch (err) {
      setPhotoError(
        err.message || 'Impossible de traiter l’image sélectionnée.',
      )
    } finally {
      setCompressing(false)
    }
  }

  const handleRemovePhoto = (photoId) => {
    setPhotos((prev) => prev.filter((item) => item.id !== photoId))
    setPhotoError('')
  }

  const resetForm = () => {
    setSelectedRoomId('')
    setSelectedCategoryId('')
    setDescription('')
    setSafetyHazard(false)
    setPhotos([])
    setFieldErrors({})
    setPhotoError('')
    setSubmitError('')
    setUploadProgress(null)
    setConfirmedTicket(null)
    idempotencyKeyRef.current = null
  }

  const validateForm = () => {
    const errors = {}
    if (!selectedRoomId) {
      errors.room = 'Veuillez sélectionner une salle.'
    }
    if (categories.length > 0 && !selectedCategoryId) {
      errors.category = 'Veuillez sélectionner une catégorie de panne.'
    }
    if (description.trim().length < MIN_DESCRIPTION_LENGTH) {
      errors.description = `La description doit contenir au moins ${MIN_DESCRIPTION_LENGTH} caractères.`
    }
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submittingRef.current) return

    setSubmitError('')
    if (!validateForm()) return

    submittingRef.current = true
    setSubmitting(true)
    setUploadProgress(photos.length > 0 ? 0 : null)
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `brk-${Date.now()}-${Math.random().toString(36).slice(2)}`
    }

    try {
      let photoPaths = []
      if (photos.length > 0) {
        photoPaths = await uploadBreakdownPhotos(photos, (pct) => {
          setUploadProgress(pct)
        })
      }

      const createdTicket = await reportBreakdown(
        selectedRoomId,
        description.trim(),
        photoPaths,
        selectedCategoryId || null,
        idempotencyKeyRef.current,
        safetyHazard,
      )

      idempotencyKeyRef.current = null
      setConfirmedTicket(createdTicket)
      const updatedTickets = await getMyBreakdownReports(user)
      setMyTickets(updatedTickets)

      // Nettoyage des champs après succès
      setSelectedRoomId('')
      setSelectedCategoryId('')
      setDescription('')
      setSafetyHazard(false)
      setPhotos([])
      setFieldErrors({})
      setPhotoError('')
      setUploadProgress(null)
    } catch (err) {
      // En cas d'échec, on conserve les données saisies dans le formulaire
      setSubmitError(
        err.message ||
          'Une erreur est survenue lors de l’envoi du signalement.',
      )
      setUploadProgress(null)
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const trimmedLength = description.trim().length
  const selectedCategory =
    categories.find((cat) => String(cat.id) === String(selectedCategoryId)) ||
    null
  const priorityPreview = previewTicketPriority(selectedCategory, safetyHazard)
  const showGlassHazard = isGlassHazardCategory(selectedCategory)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Signaler une panne"
        subtitle="Déclarez un dysfonctionnement matériel ou technique dans une salle et suivez l’avancement de vos signalements."
      />

      {/* Partie 1 : Formulaire ou Carte de confirmation */}
      <section aria-label="Formulaire de signalement">
        {confirmedTicket ? (
          <div className="max-w-2xl rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-left sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
              <div>
                <p className="text-xs font-medium text-[var(--color-text-secondary)]">
                  Signalement enregistré
                </p>
                <h2 className="mt-0.5 text-base font-semibold tabular-nums text-[var(--color-text-primary)]">
                  Ticket {confirmedTicket.ticket_number}
                </h2>
              </div>
              <StatusBadge
                label={urgencyLabel(
                  confirmedTicket.urgency_code || confirmedTicket.urgency,
                )}
                tone={urgencyTone(
                  confirmedTicket.urgency_code || confirmedTicket.urgency,
                )}
              />
            </div>

            <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[var(--color-text-muted)]">Salle concernée</dt>
                <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                  {confirmedTicket.room_label}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--color-text-muted)]">Date et heure</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-[var(--color-text-primary)]">
                  {confirmedTicket.created_at || 'À l’instant'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--color-text-muted)]">Échéance cible</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-[var(--color-text-primary)]">
                  {formatDueAt(confirmedTicket.due_at) || 'Immédiat'}
                </dd>
              </div>
              {confirmedTicket.assignment && (
                <div>
                  <dt className="text-[var(--color-text-muted)]">
                    Intervenant assigné
                  </dt>
                  <dd className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                    {confirmedTicket.assigned_fixer_name ||
                      'En attente d’affectation'}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-3.5">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setActiveTicket(confirmedTicket)}
              >
                Voir mon signalement
              </Button>
              <Button variant="secondary" size="sm" onClick={resetForm}>
                Nouveau signalement
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="max-w-2xl space-y-4 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-left sm:p-5"
          >
            {submitError && (
              <div
                role="alert"
                className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2 text-xs text-[var(--color-status-danger-text)]"
              >
                {submitError}
              </div>
            )}

            {/* 1. Salle */}
            <FormField
              label="Salle"
              htmlFor="breakdown-room"
              error={fieldErrors.room}
              required
            >
              <RoomSearchSelect
                id="breakdown-room"
                rooms={rooms}
                value={selectedRoomId}
                onChange={(roomId) => {
                  setSelectedRoomId(roomId)
                  setFieldErrors((prev) => ({ ...prev, room: undefined }))
                }}
                error={fieldErrors.room}
              />
            </FormField>

            {/* 1b. Catégorie de panne */}
            {categories.length > 0 && (
              <FormField
                label="Catégorie de panne"
                htmlFor="breakdown-category"
                error={fieldErrors.category}
                required
              >
                <SelectInput
                  id="breakdown-category"
                  value={selectedCategoryId}
                  onChange={(e) => {
                    setSelectedCategoryId(e.target.value)
                    setSafetyHazard(false)
                    setFieldErrors((prev) => ({ ...prev, category: undefined }))
                  }}
                  aria-invalid={Boolean(fieldErrors.category)}
                >
                  <option value="">Sélectionner une catégorie...</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name_fr}
                    </option>
                  ))}
                </SelectInput>
              </FormField>
            )}

            {/* 1c. Urgence calculée automatiquement (lecture seule) */}
            {selectedCategory && (
              <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[var(--color-text-secondary)]">
                    Urgence calculée automatiquement :
                  </span>
                  <StatusBadge
                    label={urgencyLabel(priorityPreview.urgency)}
                    tone={urgencyTone(priorityPreview.urgency)}
                  />
                  <span className="text-[var(--color-text-muted)]">
                    Priorité n° {priorityPreview.rank} ·{' '}
                    {URGENCY_RESPONSE_LABEL[priorityPreview.urgency]}
                  </span>
                </div>
                {showGlassHazard && (
                  <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-[var(--color-text-primary)]">
                    <input
                      type="checkbox"
                      checked={safetyHazard}
                      onChange={(e) => setSafetyHazard(e.target.checked)}
                      className="mt-0.5 accent-[var(--color-primary)]"
                    />
                    <span>
                      Verre cassé / danger immédiat (fait passer le
                      signalement en urgence critique)
                    </span>
                  </label>
                )}
              </div>
            )}

            {/* 2. Description */}
            <FormField
              label="Description"
              htmlFor="breakdown-description"
              error={fieldErrors.description}
              required
            >
              <TextareaInput
                id="breakdown-description"
                rows={4}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value)
                  if (e.target.value.trim().length >= MIN_DESCRIPTION_LENGTH) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      description: undefined,
                    }))
                  }
                }}
                placeholder="Décrivez précisément le problème constaté (équipement, nature de la panne)..."
                aria-invalid={Boolean(fieldErrors.description)}
              />
              <div className="flex items-center justify-between pt-1 text-[11px] tabular-nums">
                <span
                  className={
                    trimmedLength >= MIN_DESCRIPTION_LENGTH
                      ? 'text-[var(--color-text-secondary)]'
                      : 'text-[var(--color-text-muted)]'
                  }
                >
                  {trimmedLength} caractère{trimmedLength > 1 ? 's' : ''} (minimum{' '}
                  {MIN_DESCRIPTION_LENGTH})
                </span>
              </div>
            </FormField>

            {/* 3. Photos (optionnel, max 3) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--color-text-primary)]">
                  Photos (optionnel, {photos.length}/{MAX_PHOTOS})
                </span>
                {compressing && (
                  <span className="text-[11px] text-[var(--color-text-secondary)]">
                    Compression en cours...
                  </span>
                )}
              </div>

              {/* Inputs cachés liés aux deux boutons */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFilesSelected}
                className="sr-only"
                aria-label="Prendre une photo avec la caméra"
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFilesSelected}
                className="sr-only"
                aria-label="Choisir des photos depuis la galerie"
              />

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={submitting || compressing || photos.length >= MAX_PHOTOS}
                  onClick={() => cameraInputRef.current?.click()}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  Prendre une photo
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={submitting || compressing || photos.length >= MAX_PHOTOS}
                  onClick={() => galleryInputRef.current?.click()}
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Choisir depuis la galerie
                </Button>
              </div>

              <p className="text-[11px] text-[var(--color-text-muted)]">
                Compression automatique côté navigateur (1280 px max, environ 300 Ko par image).
              </p>

              {photoError && (
                <p
                  role="alert"
                  className="text-[11px] font-medium text-[var(--color-status-danger-text)]"
                >
                  {photoError}
                </p>
              )}

              {photos.length > 0 && (
                <ul className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
                  {photos.map((photo) => (
                    <li
                      key={photo.id}
                      className="overflow-hidden rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)]"
                    >
                      <img
                        src={photo.previewUrl}
                        alt={photo.name}
                        className="h-24 w-full object-cover"
                      />
                      <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-[11px]">
                        <span className="truncate tabular-nums text-[var(--color-text-secondary)]">
                          {photo.sizeKB} Ko
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo.id)}
                          disabled={submitting}
                          aria-label={`Supprimer ${photo.name}`}
                          className="inline-flex items-center gap-1 font-medium text-[var(--color-status-danger-text)] hover:underline disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          Retirer
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {uploadProgress !== null && (
                <div className="space-y-1 pt-1" role="status" aria-live="polite">
                  <div className="flex justify-between text-[11px] tabular-nums text-[var(--color-text-secondary)]">
                    <span>Téléversement des photos...</span>
                    <span>{uploadProgress} %</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded bg-[var(--color-bg-subtle)]">
                    <div
                      className="h-full bg-[var(--color-primary)] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 5. Bouton d'envoi */}
            <div className="border-t border-[var(--color-border)] pt-3.5">
              <Button
                type="submit"
                variant="primary"
                disabled={submitting || compressing}
              >
                {submitting
                  ? 'Envoi en cours...'
                  : 'Envoyer le signalement'}
              </Button>
            </div>
          </form>
        )}
      </section>

      {/* Partie 2 : Mes signalements */}
      <section aria-label="Mes signalements" className="space-y-2.5 text-left">
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Mes signalements ({myTickets.length})
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Cliquez sur une ligne pour consulter les photos, la description et l’historique d’intervention.
          </p>
        </div>

        {loadingTickets ? (
          <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-xs text-[var(--color-text-secondary)]">
            Chargement de vos signalements...
          </div>
        ) : myTickets.length === 0 ? (
          <EmptyState
            title="Aucun signalement déposé"
            description="Vous n’avez pas encore signalé de panne."
          />
        ) : (
          <div className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
            <div className="max-h-[420px] overflow-x-auto overflow-y-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]">
                    <th className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2 font-semibold whitespace-nowrap">
                      Numéro
                    </th>
                    <th className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2 font-semibold whitespace-nowrap">
                      Salle
                    </th>
                    <th className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2 font-semibold whitespace-nowrap">
                      Urgence
                    </th>
                    <th className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2 font-semibold whitespace-nowrap">
                      Échéance
                    </th>
                    <th className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2 font-semibold whitespace-nowrap">
                      Statut
                    </th>
                    <th className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2 font-semibold whitespace-nowrap">
                      Progression
                    </th>
                    <th className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2 font-semibold whitespace-nowrap">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {myTickets.map((ticket) => (
                    <tr
                      key={ticket.id}
                      onClick={() => setActiveTicket(ticket)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setActiveTicket(ticket)
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`Ouvrir le détail du signalement ${ticket.ticket_number}`}
                      className="cursor-pointer transition-colors hover:bg-[var(--color-bg-hover)]"
                    >
                      <td className="px-3 py-2.5 font-semibold whitespace-nowrap text-[var(--color-primary)]">
                        {ticket.ticket_number}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--color-text-primary)]">
                        {ticket.room_label}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusBadge
                          label={urgencyLabel(
                            ticket.urgency_code || ticket.urgency,
                          )}
                          tone={urgencyTone(
                            ticket.urgency_code || ticket.urgency,
                          )}
                        />
                      </td>
                      <td
                        className={`px-3 py-2.5 whitespace-nowrap ${
                          dueState(ticket.due_at) === 'overdue'
                            ? 'font-semibold text-[var(--color-status-danger-text)]'
                            : dueState(ticket.due_at) === 'soon'
                              ? 'font-semibold text-[var(--color-status-warning-text)]'
                              : 'text-[var(--color-text-secondary)]'
                        }`}
                      >
                        {formatDueAt(ticket.due_at) || '—'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusBadge
                          label={ticket.status}
                          tone={STATUS_TONE[ticket.status] || 'neutral'}
                        />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-medium text-[var(--color-text-primary)]">
                        {ticket.progress} %
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[var(--color-text-secondary)]">
                        {ticket.created_at}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <TicketDetailDrawer
        ticket={activeTicket}
        onClose={() => setActiveTicket(null)}
        onUrgencyUpdated={(ticketId, data) => {
          const patch = {
            urgency: data.urgency,
            urgency_code: data.urgency_code,
            priority_rank: data.priority_rank,
            due_at: data.due_at,
          }
          setMyTickets((prev) =>
            prev.map((item) =>
              item.id === ticketId ? { ...item, ...patch } : item,
            ),
          )
          setActiveTicket((prev) =>
            prev && (prev.id || prev.ticket_id) === ticketId
              ? { ...prev, ...patch }
              : prev,
          )
        }}
      />
    </div>
  )
}
