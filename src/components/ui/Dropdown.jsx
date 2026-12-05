import { useEffect, useRef, useState } from 'react'

export default function Dropdown({
  trigger,
  children,
  align = 'right',
  panelWidthClass = 'w-64',
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    const handleEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [])

  const close = () => setOpen(false)
  const toggle = () => setOpen((prev) => !prev)

  return (
    <div className="relative" ref={containerRef}>
      {trigger({ open, toggle, close })}
      {open && (
        <div
          className={`qaa-pop-in fixed inset-x-3 top-15 z-40 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-overlay)] sm:absolute sm:inset-x-auto sm:top-full sm:mt-1.5 ${
            align === 'left' ? 'sm:left-0' : 'sm:right-0'
          } ${panelWidthClass}`}
        >
          {typeof children === 'function' ? children({ close }) : children}
        </div>
      )}
    </div>
  )
}
