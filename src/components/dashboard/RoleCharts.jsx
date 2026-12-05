import { useState } from 'react'

function ChartCard({ title, subtitle, empty, emptyMessage, legend, children }) {
  return (
    <section className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] text-left">
      <div className="border-b border-[var(--color-border)] px-4 py-3">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
            {subtitle}
          </p>
        )}
      </div>

      <div className="p-4">
        {empty ? (
          <div className="flex h-44 items-center justify-center rounded border border-dashed border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 text-center text-xs text-[var(--color-text-secondary)]">
            {emptyMessage || 'Aucune donnée disponible pour le moment.'}
          </div>
        ) : (
          children
        )}
      </div>

      {legend && !empty && (
        <div className="flex flex-wrap items-center gap-4 border-t border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 py-2 text-[11px] text-[var(--color-text-secondary)]">
          {legend}
        </div>
      )}
    </section>
  )
}

export function VerticalBarChart({
  title,
  subtitle,
  yAxisLabel,
  xAxisLabel,
  data = [],
  valueKey = 'value',
  labelKey = 'label',
  unit = '',
  fixedMax = null,
  formatTooltip,
  emptyMessage,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null)
  const values = data.map((d) => Number(d[valueKey] || 0))
  const maxVal =
    fixedMax != null ? fixedMax : Math.max(1, ...values)
  const ticks = [maxVal, Math.round((maxVal * 2) / 3), Math.round(maxVal / 3), 0]

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      empty={data.length === 0}
      emptyMessage={emptyMessage}
    >
      <div className="space-y-2">
        <div className="flex items-stretch gap-3">
          {/* Y-axis label + ticks */}
          <div className="flex shrink-0 items-center gap-1.5">
            {yAxisLabel && (
              <span className="hidden text-[10px] font-medium text-[var(--color-text-muted)] [writing-mode:vertical-rl] rotate-180 sm:inline">
                {yAxisLabel}
              </span>
            )}
            <div className="flex h-48 flex-col justify-between text-right text-[10px] tabular-nums text-[var(--color-text-muted)]">
              {ticks.map((tick, idx) => (
                <span key={idx}>
                  {tick}
                  {unit === '%' ? ' %' : ''}
                </span>
              ))}
            </div>
          </div>

          {/* Bars area */}
          <div className="relative flex h-48 flex-1 items-end gap-3 border-b border-l border-[var(--color-border)] px-3 pt-4">
            {data.map((item, idx) => {
              const val = Number(item[valueKey] || 0)
              const pct = Math.min(100, Math.max(0, (val / maxVal) * 100))
              const isActive = hoveredIdx === idx
              const tooltipText = formatTooltip
                ? formatTooltip(item)
                : `${item[labelKey]} : ${val}${unit ? ` ${unit}` : ''}`

              return (
                <div
                  key={item[labelKey] || idx}
                  className="relative flex h-full flex-1 flex-col items-center justify-end"
                >
                  {isActive && (
                    <div
                      role="status"
                      className="pointer-events-none absolute -top-2 z-10 whitespace-nowrap rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--color-text-primary)]"
                    >
                      {tooltipText}
                    </div>
                  )}
                  <span className="mb-1 text-[11px] font-semibold tabular-nums text-[var(--color-text-primary)]">
                    {val}
                    {unit === '%' ? '%' : ''}
                  </span>
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                    aria-label={tooltipText}
                    className="w-full max-w-[56px] rounded-t-xs bg-[var(--color-primary)] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)]"
                    style={{ height: `${Math.max(val > 0 ? 4 : 0, pct)}%` }}
                  />
                </div>
              )
            })}
          </div>
        </div>

        {/* X-axis labels */}
        <div className="flex items-start gap-3 pl-9 sm:pl-12">
          <div className="flex flex-1 gap-3 px-3">
            {data.map((item, idx) => (
              <p
                key={item[labelKey] || idx}
                className="flex-1 truncate text-center text-[11px] text-[var(--color-text-secondary)]"
                title={item[labelKey]}
              >
                {item[labelKey]}
              </p>
            ))}
          </div>
        </div>
        {xAxisLabel && (
          <p className="text-center text-[10px] font-medium text-[var(--color-text-muted)]">
            {xAxisLabel}
          </p>
        )}
      </div>
    </ChartCard>
  )
}

const USAGE_SERIES = [
  { key: 'cours', label: 'Cours', color: 'var(--color-primary)' },
  { key: 'examen', label: 'Examen', color: 'var(--color-accent)' },
  { key: 'evenement', label: 'Événement', color: 'var(--color-status-info-text)' },
  { key: 'reunion', label: 'Réunion', color: 'var(--color-status-warning-text)' },
  { key: 'libre', label: 'Usage libre', color: 'var(--color-text-muted)' },
]

export function StackedWeeklyBarChart({
  title,
  subtitle,
  data = [],
  emptyMessage,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const totals = data.map((w) =>
    USAGE_SERIES.reduce((sum, s) => sum + Number(w[s.key] || 0), 0),
  )
  const hasAnyHours = totals.some((t) => t > 0)
  const maxTotal = Math.max(4, ...totals)
  const ticks = [
    Math.ceil(maxTotal),
    Math.ceil((maxTotal * 2) / 3),
    Math.ceil(maxTotal / 3),
    0,
  ]

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      empty={data.length === 0 || !hasAnyHours}
      emptyMessage={emptyMessage}
      legend={USAGE_SERIES.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-xs"
            style={{ backgroundColor: s.color }}
          />
          {s.label}
        </span>
      ))}
    >
      <div className="space-y-2">
        <div className="flex items-stretch gap-3">
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden text-[10px] font-medium text-[var(--color-text-muted)] [writing-mode:vertical-rl] rotate-180 sm:inline">
              Heures
            </span>
            <div className="flex h-48 flex-col justify-between text-right text-[10px] tabular-nums text-[var(--color-text-muted)]">
              {ticks.map((t, idx) => (
                <span key={idx}>{t} h</span>
              ))}
            </div>
          </div>

          <div className="relative flex h-48 flex-1 items-end gap-3 border-b border-l border-[var(--color-border)] px-3 pt-4">
            {data.map((week, idx) => {
              const total = Math.round(totals[idx] * 10) / 10
              const isActive = hoveredIdx === idx
              const breakdown = USAGE_SERIES.filter(
                (s) => Number(week[s.key] || 0) > 0,
              )
                .map((s) => `${s.label} ${week[s.key]} h`)
                .join(' · ')

              return (
                <div
                  key={week.week_start || idx}
                  className="relative flex h-full flex-1 flex-col items-center justify-end"
                >
                  {isActive && (
                    <div
                      role="status"
                      className="pointer-events-none absolute -top-2 z-10 whitespace-nowrap rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--color-text-primary)]"
                    >
                      {week.label} : {total} h{breakdown ? ` (${breakdown})` : ''}
                    </div>
                  )}
                  <span className="mb-1 text-[11px] font-semibold tabular-nums text-[var(--color-text-primary)]">
                    {total} h
                  </span>
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                    aria-label={`${week.label} : ${total} heures`}
                    className="flex w-full max-w-[52px] flex-col-reverse overflow-hidden rounded-t-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)]"
                    style={{
                      height: `${Math.min(100, (total / ticks[0]) * 100)}%`,
                    }}
                  >
                    {USAGE_SERIES.map((s) => {
                      const val = Number(week[s.key] || 0)
                      if (val <= 0 || total <= 0) return null
                      return (
                        <span
                          key={s.key}
                          style={{
                            height: `${(val / total) * 100}%`,
                            backgroundColor: s.color,
                          }}
                        />
                      )
                    })}
                  </button>
                </div>
              )
            })}
          </div>
        </div>

        <div className="flex items-start gap-3 pl-9 sm:pl-12">
          <div className="flex flex-1 gap-3 px-3">
            {data.map((w, idx) => (
              <p
                key={w.week_start || idx}
                className="flex-1 truncate text-center text-[11px] text-[var(--color-text-secondary)]"
              >
                {w.label}
              </p>
            ))}
          </div>
        </div>
        <p className="text-center text-[10px] font-medium text-[var(--color-text-muted)]">
          Semaine (4 dernières + 2 à venir)
        </p>
      </div>
    </ChartCard>
  )
}

export function HorizontalBarChart({
  title,
  subtitle,
  data = [],
  emptyMessage,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      empty={data.length === 0}
      emptyMessage={emptyMessage}
      legend={
        <>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-primary)]" />
            Occupation normale (&lt; 75 %)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-accent)]" />
            Forte sollicitation (≥ 75 %)
          </span>
        </>
      }
    >
      <div className="space-y-2.5">
        <div className="flex justify-between text-[10px] font-medium text-[var(--color-text-muted)]">
          <span>Salle</span>
          <span>Taux d’occupation (% sur 60 h hebdo)</span>
        </div>

        <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
          {data.map((room, idx) => {
            const pct = Math.min(100, Math.max(0, Number(room.occupancy_pct || 0)))
            const isHigh = pct >= 75
            const isActive = hoveredIdx === idx
            const tooltipText = `${room.room_code} (${room.building_name}) : ${room.booked_hours} h / ${room.capacity_hours} h (${pct} %)`

            return (
              <div
                key={room.room_id || idx}
                className="relative space-y-1"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--color-text-primary)]">
                    {room.room_code}{' '}
                    <span className="text-[11px] font-normal text-[var(--color-text-secondary)]">
                      ({room.building_name})
                    </span>
                  </span>
                  <span className="tabular-nums text-[var(--color-text-secondary)]">
                    {room.booked_hours} / {room.capacity_hours} h •{' '}
                    <strong className="font-semibold text-[var(--color-text-primary)]">
                      {pct} %
                    </strong>
                  </span>
                </div>
                <div
                  tabIndex={0}
                  onFocus={() => setHoveredIdx(idx)}
                  onBlur={() => setHoveredIdx(null)}
                  aria-label={tooltipText}
                  className="relative h-2.5 w-full overflow-hidden rounded-xs bg-[var(--color-bg-subtle)]"
                >
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: isHigh
                        ? 'var(--color-accent)'
                        : 'var(--color-primary)',
                    }}
                  />
                </div>
                {isActive && (
                  <p className="text-[11px] font-medium text-[var(--color-primary-dark)]">
                    {tooltipText}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </ChartCard>
  )
}

export function PeakHoursLineChart({
  title,
  subtitle,
  data = [],
  emptyMessage,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null)
  const counts = data.map((d) => Number(d.bookings_count || 0))
  const hasAny = counts.some((c) => c > 0)
  const maxVal = Math.max(1, ...counts)

  const width = 640
  const height = 200
  const padLeft = 36
  const padRight = 16
  const padTop = 16
  const padBottom = 28
  const innerW = width - padLeft - padRight
  const innerH = height - padTop - padBottom

  const points = data.map((d, idx) => {
    const x =
      data.length > 1
        ? padLeft + (idx / (data.length - 1)) * innerW
        : padLeft + innerW / 2
    const y = padTop + innerH - (Number(d.bookings_count || 0) / maxVal) * innerH
    return { ...d, x, y }
  })

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ')
  const activePoint = hoveredIdx != null ? points[hoveredIdx] : null

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      empty={data.length === 0 || !hasAny}
      emptyMessage={emptyMessage}
    >
      <div className="relative space-y-1">
        {activePoint && (
          <div
            role="status"
            className="mb-1 inline-block rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-primary)]"
          >
            {activePoint.label} : {activePoint.bookings_count} réservation
            {activePoint.bookings_count > 1 ? 's' : ''} confirmée
            {activePoint.bookings_count > 1 ? 's' : ''}
          </div>
        )}
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-52 w-full overflow-visible"
          role="img"
          aria-label={title}
        >
          {/* Horizontal gridlines & Y ticks */}
          {[0, 0.5, 1].map((ratio) => {
            const y = padTop + innerH * (1 - ratio)
            const tickVal = Math.round(maxVal * ratio)
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="var(--color-border)"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--color-text-muted)"
                >
                  {tickVal}
                </text>
              </g>
            )
          })}

          {/* Axes */}
          <line
            x1={padLeft}
            y1={padTop}
            x2={padLeft}
            y2={padTop + innerH}
            stroke="var(--color-border-strong)"
            strokeWidth="1"
          />

          {/* Line */}
          <polyline
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth="2.5"
            points={polylinePoints}
          />

          {/* Data points & X labels */}
          {points.map((p, idx) => (
            <g key={p.hour_num}>
              <circle
                cx={p.x}
                cy={p.y}
                r={hoveredIdx === idx ? 5.5 : 4}
                fill={
                  hoveredIdx === idx
                    ? 'var(--color-accent)'
                    : 'var(--color-primary)'
                }
                stroke="var(--color-bg-surface)"
                strokeWidth="1.5"
                tabIndex={0}
                role="button"
                aria-label={`${p.label} : ${p.bookings_count} réservations`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                className="cursor-pointer outline-none"
              />
              <text
                x={p.x}
                y={height - 8}
                textAnchor="middle"
                fontSize="10"
                fill="var(--color-text-secondary)"
              >
                {p.label}
              </text>
            </g>
          ))}
        </svg>
        <div className="flex justify-between text-[10px] font-medium text-[var(--color-text-muted)]">
          <span>Axe Y : Réservations confirmées</span>
          <span>Axe X : Heure de la journée (08h–19h)</span>
        </div>
      </div>
    </ChartCard>
  )
}
