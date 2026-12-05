import { useState } from 'react'
import { Info, Table2, TrendingUp } from 'lucide-react'
import {
  colorizeOccupancy,
  entityLabel,
  formatHours,
  formatInt,
  formatNumber,
  formatPercent,
  formatWeek,
  niceAxisMax,
  shortEntityName,
  topDepartment,
} from './doyenUtils'

const MODES = [
  { id: 'pct', label: 'Taux (%)' },
  { id: 'hours', label: 'Heures confirmées' },
]

export default function DoyenOccupancyChart({ occupancy = [], weekStart }) {
  const [mode, setMode] = useState('pct')
  const [activeId, setActiveId] = useState(null)

  const rows = colorizeOccupancy(occupancy)
  const isPct = mode === 'pct'
  const valueOf = (row) =>
    isPct ? Number(row.occupancy_pct) || 0 : Number(row.booked_hours) || 0

  const rawMax = rows.reduce((max, row) => Math.max(max, valueOf(row)), 0)
  // Very low rates (0.3–1.3 %) would be invisible on a 0–100 % axis, so the
  // axis is zoomed to max × 3 and rounded to a readable bound.
  const axisMax = niceAxisMax(Math.max(rawMax * 3, 1))
  const formatValue = (value) =>
    isPct ? formatPercent(value) : formatHours(value)

  const totalHours = rows.reduce(
    (sum, row) => sum + (Number(row.booked_hours) || 0),
    0,
  )
  const leader = topDepartment(occupancy)
  const insight =
    totalHours <= 0
      ? 'Aucune heure confirmée cette semaine.'
      : leader
        ? `${shortEntityName(leader.entity_name)} est le département le plus occupé (${formatPercent(leader.occupancy_pct)}).`
        : 'Aucun département enregistré.'

  const activeRow = rows.find((row) => row.entity_id === activeId) || null
  const week = formatWeek(weekStart)

  return (
    <section
      aria-labelledby="doyen-occupancy-title"
      className="doyen-fade-in rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-22px_rgba(16,24,40,0.35)] sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 text-start">
          <h2
            id="doyen-occupancy-title"
            className="text-base font-semibold text-[var(--color-text-primary)]"
          >
            Occupation hebdomadaire par département
          </h2>
          <p className="mt-1 text-[13px] text-[var(--color-text-secondary)]">
            {week ? `Semaine du ${week} · ` : ''}
            Dimanche – Jeudi, 08:00 – 20:00 · Capacité de référence : 60 h par
            salle et par semaine.
          </p>
        </div>

        <div
          role="group"
          aria-label="Mesure affichée dans le graphique"
          className="inline-flex shrink-0 self-start rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-0.5"
        >
          {MODES.map((item) => {
            const selected = mode === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                aria-pressed={selected}
                className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
                  selected
                    ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[0_1px_2px_rgba(16,24,40,0.12)]'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Hover/focus detail readout (tooltip equivalent, never overflows). */}
      <div
        aria-live="polite"
        className="mt-4 flex min-h-[38px] items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-3 py-2 text-[12px] text-[var(--color-text-secondary)]"
      >
        {activeRow ? (
          <>
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: activeRow.color }}
            />
            <span className="min-w-0">
              <strong className="font-semibold text-[var(--color-text-primary)]">
                {entityLabel(activeRow)}
              </strong>{' '}
              — {formatInt(activeRow.room_count)} salles ·{' '}
              {formatHours(activeRow.booked_hours)} confirmées ·{' '}
              {formatHours(activeRow.capacity_hours)} de capacité ·{' '}
              {formatPercent(activeRow.occupancy_pct)} d’occupation
            </span>
          </>
        ) : (
          <span>
            Survolez ou sélectionnez une barre pour voir le détail (salles,
            heures, capacité, taux).
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 py-10 text-center text-[13px] text-[var(--color-text-secondary)]">
          Aucune donnée d’occupation pour cette semaine.
        </div>
      ) : (
        <div className="mt-5">
          <div className="flex items-center gap-3 text-[11px] tabular-nums text-[var(--color-text-muted)]">
            <div className="w-40 shrink-0 sm:w-56" aria-hidden="true" />
            <div className="flex flex-1 justify-between">
              <span>{formatValue(0)}</span>
              <span>{formatValue(axisMax / 2)}</span>
              <span>{formatValue(axisMax)}</span>
            </div>
            <div className="w-20 shrink-0" aria-hidden="true" />
          </div>

          <ul className="mt-2 space-y-3">
            {rows.map((row) => {
              const value = valueOf(row)
              const widthPct =
                axisMax > 0 ? Math.min(100, (value / axisMax) * 100) : 0
              const width = value > 0 ? Math.max(widthPct, 1.5) : 0
              const tooltip = `${entityLabel(row)} · ${formatInt(row.room_count)} salles · ${formatHours(row.booked_hours)} confirmées · ${formatHours(row.capacity_hours)} de capacité · ${formatPercent(row.occupancy_pct)} d’occupation`
              return (
                <li key={row.entity_id} className="flex items-center gap-3">
                  <div className="w-40 shrink-0 text-start sm:w-56">
                    <p
                      className="truncate text-[13px] font-medium text-[var(--color-text-primary)]"
                      title={entityLabel(row)}
                    >
                      {shortEntityName(entityLabel(row))}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {formatInt(row.room_count)} salles
                    </p>
                  </div>

                  <div className="relative h-8 flex-1 overflow-hidden rounded-full bg-[var(--color-bg-subtle)]">
                    <button
                      type="button"
                      onMouseEnter={() => setActiveId(row.entity_id)}
                      onMouseLeave={() => setActiveId(null)}
                      onFocus={() => setActiveId(row.entity_id)}
                      onBlur={() => setActiveId(null)}
                      aria-label={tooltip}
                      title={tooltip}
                      className="doyen-bar-fill absolute inset-y-0 start-0 rounded-full transition-[filter] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                      style={{
                        width: `${width}%`,
                        backgroundColor: row.color,
                      }}
                    />
                  </div>

                  <div className="w-20 shrink-0 text-end">
                    <span className="text-[13px] font-semibold tabular-nums text-[var(--color-text-primary)]">
                      {formatValue(value)}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] px-3 py-2 text-[13px] text-[var(--color-primary-dark)]">
        <TrendingUp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>{insight}</p>
      </div>

      <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--color-text-muted)]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Des taux très bas peuvent indiquer que l’emploi du temps n’est pas encore
        renseigné. L’axe est ajusté (0 – {formatNumber(axisMax)})
        {isPct ? ' %' : ' h'} pour rendre les faibles volumes lisibles.
      </p>

      {rows.length > 0 && (
        <details className="mt-4">
          <summary className="inline-flex cursor-pointer items-center gap-1.5 rounded text-[11px] font-medium text-[var(--color-primary)] hover:underline">
            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            Afficher les données sous forme de tableau
          </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-[12px]">
              <caption className="sr-only">
                Occupation hebdomadaire des salles par département
              </caption>
              <thead>
                <tr className="border-b border-[var(--color-border)] text-[11px] uppercase tracking-wide text-[var(--color-text-muted)]">
                  <th scope="col" className="py-2 pe-3 text-start font-semibold">
                    Département
                  </th>
                  <th scope="col" className="py-2 pe-3 text-end font-semibold">
                    Salles
                  </th>
                  <th scope="col" className="py-2 pe-3 text-end font-semibold">
                    Heures
                  </th>
                  <th scope="col" className="py-2 pe-3 text-end font-semibold">
                    Capacité
                  </th>
                  <th scope="col" className="py-2 text-end font-semibold">
                    Taux
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {rows.map((row) => (
                  <tr key={row.entity_id}>
                    <th
                      scope="row"
                      className="py-2 pe-3 text-start font-medium text-[var(--color-text-primary)]"
                    >
                      {entityLabel(row)}
                    </th>
                    <td className="py-2 pe-3 text-end tabular-nums text-[var(--color-text-secondary)]">
                      {formatInt(row.room_count)}
                    </td>
                    <td className="py-2 pe-3 text-end tabular-nums text-[var(--color-text-secondary)]">
                      {formatHours(row.booked_hours)}
                    </td>
                    <td className="py-2 pe-3 text-end tabular-nums text-[var(--color-text-secondary)]">
                      {formatHours(row.capacity_hours)}
                    </td>
                    <td className="py-2 text-end tabular-nums font-semibold text-[var(--color-text-primary)]">
                      {formatPercent(row.occupancy_pct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  )
}
