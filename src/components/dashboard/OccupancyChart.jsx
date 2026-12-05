import { useState } from 'react'
import { OCCUPANCY_BY_BUILDING, OCCUPANCY_BY_DAY } from '../../data/mockSchedule'

export default function OccupancyChart() {
  const [mode, setMode] = useState('building')
  const dataset = mode === 'building' ? OCCUPANCY_BY_BUILDING : OCCUPANCY_BY_DAY

  const averageRate = Math.round(
    dataset.reduce((sum, item) => sum + item.rate, 0) / dataset.length,
  )

  return (
    <section className="flex h-full flex-col rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
      <div className="flex flex-col gap-3 border-b border-[var(--color-border)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Taux d’occupation des espaces
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Moyenne observée :{' '}
            <strong className="font-semibold tabular-nums text-[var(--color-text-primary)]">
              {averageRate} %
            </strong>{' '}
            • Seuil cible universitaire : 75 %
          </p>
        </div>

        <div
          className="inline-flex self-start rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-0.5 sm:self-auto"
          role="group"
          aria-label="Axe d’analyse de l’occupation"
        >
          <button
            type="button"
            onClick={() => setMode('building')}
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              mode === 'building'
                ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] ring-1 ring-[var(--color-border)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            Par bâtiment
          </button>
          <button
            type="button"
            onClick={() => setMode('day')}
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              mode === 'day'
                ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] ring-1 ring-[var(--color-border)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            Par jour
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-4 p-4">
        {dataset.map((item) => {
          const isHigh = item.rate >= 75
          return (
            <div key={item.label} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--color-text-primary)]">
                  {item.fullName}
                </span>
                <span className="tabular-nums text-[var(--color-text-secondary)]">
                  {item.occupied}/{item.total} créneaux •{' '}
                  <strong className="font-semibold text-[var(--color-text-primary)]">
                    {item.rate} %
                  </strong>
                </span>
              </div>

              <div className="relative h-2 w-full overflow-hidden rounded-sm bg-[var(--color-neutral-bg)]">
                <div
                  className={`h-full transition-all duration-200 ${
                    isHigh ? 'bg-[var(--color-navy)]' : 'bg-[var(--color-accent)]'
                  }`}
                  style={{ width: `${item.rate}%` }}
                  role="progressbar"
                  aria-valuenow={item.rate}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${item.fullName} : ${item.rate} %`}
                />
                {/* Repère seuil cible 75% */}
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 w-px bg-[var(--color-text-muted)]/50"
                  style={{ left: '75%' }}
                />
              </div>
            </div>
          )
        })}
      </div>

      {/* Légende claire */}
      <div className="flex flex-wrap items-center gap-4 border-t border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 py-2.5 text-[11px] text-[var(--color-text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-accent)]" />
          Charge normale (&lt; 75 %)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-navy)]" />
          Forte sollicitation (≥ 75 %)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-px bg-[var(--color-text-muted)]" />
          Seuil cible (75 %)
        </span>
      </div>
    </section>
  )
}
