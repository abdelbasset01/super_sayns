import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'

function formatRoomLabel(room) {
  return `${room.code}, ${room.building}, ${room.floor}`
}

export default function RoomSearchSelect({
  id,
  rooms,
  value,
  onChange,
  error,
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const containerRef = useRef(null)
  const searchInputRef = useRef(null)

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === value || r.code === value) || null,
    [rooms, value],
  )

  const groupedRooms = useMemo(() => {
    const cleanQuery = query.trim().toLowerCase()
    const filtered = rooms.filter((room) => {
      if (!cleanQuery) return true
      return formatRoomLabel(room).toLowerCase().includes(cleanQuery)
    })

    const groupsMap = new Map()
    filtered.forEach((room) => {
      if (!groupsMap.has(room.building)) {
        groupsMap.set(room.building, [])
      }
      groupsMap.get(room.building).push(room)
    })

    return Array.from(groupsMap.entries()).map(([building, items]) => ({
      building,
      items,
    }))
  }, [rooms, query])

  const flatRooms = useMemo(
    () => groupedRooms.flatMap((group) => group.items),
    [groupedRooms],
  )

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  useEffect(() => {
    if (open && searchInputRef.current) {
      searchInputRef.current.focus()
    }
  }, [open])

  const handleSelect = (room) => {
    onChange(room.id)
    setOpen(false)
    setQuery('')
  }

  const handleKeyDown = (event) => {
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        setOpen(true)
        setActiveIndex(0)
      }
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) =>
        flatRooms.length === 0 ? 0 : Math.min(prev + 1, flatRooms.length - 1),
      )
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) => Math.max(prev - 1, 0))
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()
      const picked = flatRooms[activeIndex]
      if (picked) handleSelect(picked)
    }
  }

  const listboxId = `${id}-listbox`

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <div className="flex items-center gap-1">
        <button
          id={id}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-invalid={Boolean(error)}
          onClick={() => setOpen((prev) => !prev)}
          className={`flex w-full items-center justify-between gap-2 rounded border bg-[var(--color-bg-surface)] px-3 py-2 text-left text-[13px] transition-colors ${
            error
              ? 'border-[var(--color-status-danger-border)]'
              : 'border-[var(--color-border)] focus:border-[var(--color-primary)]'
          }`}
        >
          <span
            className={`truncate ${
              selectedRoom
                ? 'text-[var(--color-text-primary)]'
                : 'text-[var(--color-text-muted)]'
            }`}
          >
            {selectedRoom
              ? formatRoomLabel(selectedRoom)
              : 'Sélectionner une salle...'}
          </span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]"
            aria-hidden="true"
          />
        </button>

        {selectedRoom && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Effacer la salle sélectionnée"
            className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute right-0 left-0 z-30 mt-1 rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
          <div className="border-b border-[var(--color-border)] p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setActiveIndex(0)
                }}
                placeholder="Filtrer par code, bâtiment ou étage..."
                aria-label="Filtrer les salles"
                className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] py-1.5 pr-2.5 pl-8 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-[var(--color-bg-surface)] focus:outline-none"
              />
            </div>
          </div>

          <div
            id={listboxId}
            role="listbox"
            aria-label="Liste des salles groupées par bâtiment"
            className="max-h-60 overflow-y-auto py-1"
          >
            {groupedRooms.length === 0 ? (
              <p className="px-3 py-3 text-xs text-[var(--color-text-secondary)]">
                Aucune salle ne correspond à votre recherche.
              </p>
            ) : (
              groupedRooms.map((group) => (
                <div key={group.building}>
                  <div className="border-y border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-1.5 text-[11px] font-semibold text-[var(--color-text-secondary)] first:border-t-0">
                    {group.building}
                  </div>
                  <ul>
                    {group.items.map((room) => {
                      const flatIdx = flatRooms.findIndex(
                        (r) => r.id === room.id,
                      )
                      const isSelected = room.id === value
                      const isActive = flatIdx === activeIndex
                      return (
                        <li key={room.id}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => handleSelect(room)}
                            className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs ${
                              isSelected
                                ? 'bg-[var(--color-primary-soft)] font-semibold text-[var(--color-primary)]'
                                : isActive
                                  ? 'bg-[var(--color-bg-hover)] text-[var(--color-text-primary)]'
                                  : 'text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]'
                            }`}
                          >
                            <span>{formatRoomLabel(room)}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
