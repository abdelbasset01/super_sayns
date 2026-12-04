import { useEffect, useState } from 'react'
import { Image as ImageIcon, X } from 'lucide-react'
import { getTicketPhotoSignedUrl } from '../../lib/api'

export function SignedTicketThumbnail({
  ticketId,
  photoPath,
  alt = 'Photo panne',
  className = 'h-12 w-16',
  onOpen,
}) {
  const [src, setSrc] = useState('')
  const [loading, setLoading] = useState(Boolean(ticketId && photoPath))

  useEffect(() => {
    let active = true
    if (!ticketId || !photoPath) {
      setSrc('')
      setLoading(false)
      return undefined
    }
    setLoading(true)
    getTicketPhotoSignedUrl(ticketId, photoPath)
      .then((url) => {
        if (active) setSrc(url || '')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [ticketId, photoPath])

  if (loading) {
    return (
      <div
        className={`${className} animate-pulse rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)]`}
        aria-label="Chargement de la photo"
      />
    )
  }

  if (!src) {
    return (
      <div
        className={`${className} flex items-center justify-center rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)]`}
        title="Photo indisponible"
      >
        <ImageIcon className="h-4 w-4" aria-hidden="true" />
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        if (onOpen) onOpen(src)
      }}
      className={`${className} block overflow-hidden rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] transition-opacity hover:opacity-90`}
      aria-label={`Agrandir ${alt}`}
    >
      <img src={src} alt={alt} className="h-full w-full object-cover" />
    </button>
  )
}

export function PhotoLightbox({ src, alt = 'Photo du signalement', onClose }) {
  useEffect(() => {
    if (!src) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [src, onClose])

  if (!src) return null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Aperçu de la photo"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer l’aperçu"
          className="absolute top-3 right-3 rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)]/90 p-1.5 text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <img
          src={src}
          alt={alt}
          className="max-h-[82vh] max-w-full rounded object-contain"
        />
      </div>
    </div>
  )
}
