import React from 'react'

/**
 * Simple SVG donut chart (no dependencies).
 * segments: [{ label, value, color }]
 */
export default function DonutChart({
  segments,
  size = 160,
  thickness = 28,
  centerLabel,
  centerValue,
  ariaLabel = 'Statistiques des salles',
  formatValue = (value) => value,
}) {
  const total = segments.reduce((s, seg) => s + (Number(seg.value) || 0), 0)
  const radius = (size - thickness) / 2
  const circumference = 2 * Math.PI * radius
  let offset = 0

  const arcs = segments.map((seg) => {
    const value = Number(seg.value) || 0
    const frac = total > 0 ? value / total : 0
    const dash = frac * circumference
    const gap = circumference - dash
    const arc = {
      ...seg,
      value,
      dash,
      gap,
      // rotate so we start at top
      rotation: (offset / (total || 1)) * 360 - 90,
    }
    offset += value
    return arc
  })

  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={ariaLabel}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-border, #e5e7eb)"
            strokeWidth={thickness}
          />
          {total > 0 && arcs.map((arc, i) => (
            arc.value > 0 ? (
              <circle
                key={arc.label + i}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={thickness}
                strokeDasharray={`${arc.dash} ${arc.gap}`}
                strokeDashoffset={0}
                transform={`rotate(${arc.rotation} ${size / 2} ${size / 2})`}
              />
            ) : null
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-semibold tabular-nums text-[var(--color-text-primary)]">{centerValue ?? total}</span>
          <span className="text-[11px] text-[var(--color-text-secondary)]">{centerLabel ?? 'Total'}</span>
        </div>
      </div>

      <div className="w-full space-y-2 text-left">
        {segments.map((seg) => {
          const value = Number(seg.value) || 0
          const pct = total > 0 ? Math.round((value / total) * 100) : 0
          return (
            <div key={seg.label} className="space-y-0.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: seg.color }} aria-hidden="true" />
                  <span className="truncate text-[var(--color-text-primary)]">{seg.label}</span>
                </div>
                <span className="shrink-0 tabular-nums text-[var(--color-text-secondary)]">
                  <span className="font-semibold text-[var(--color-text-primary)]">{formatValue(value)}</span> ({pct}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded bg-[var(--color-bg-subtle,#f3f4f6)]">
                <div className="h-full rounded" style={{ width: `${pct}%`, backgroundColor: seg.color }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
