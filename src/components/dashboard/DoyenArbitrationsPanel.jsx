import { Link } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import PriorityBadge from '../ui/PriorityBadge'
import { formatSlot } from './doyenUtils'

export default function DoyenArbitrationsPanel({ arbitrages = [] }) {
  const count = arbitrages.length

  return (
    <section
      aria-labelledby="doyen-arbitrages-title"
      className="doyen-fade-in rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-22px_rgba(16,24,40,0.35)] sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2
            id="doyen-arbitrages-title"
            className="text-base font-semibold text-[var(--color-text-primary)]"
          >
            Arbitrages inter-départements en cours
          </h2>
          <span
            className="rounded-full bg-[var(--color-bg-subtle)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--color-text-secondary)]"
            aria-label={`${count} arbitrage${count > 1 ? 's' : ''} en cours`}
          >
            {count}
          </span>
        </div>
        <Link
          to="/arbitrages"
          className="rounded text-[12px] font-medium text-[var(--color-primary)] hover:underline"
        >
          Ouvrir la page Arbitrages
        </Link>
      </header>

      {count === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-lg border border-dashed border-[var(--color-status-success-border)] bg-[var(--color-status-success-bg)] px-4 py-8 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--color-bg-surface)] text-[var(--color-status-success-text)]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-[var(--color-status-success-text)]">
            Tout est à jour
          </p>
          <p className="max-w-md text-[13px] text-[var(--color-text-secondary)]">
            Tous les arbitrages inter-départements ont été traités.
          </p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--color-border)]">
          {arbitrages.map((item) => (
            <li
              key={item.booking_id}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 text-start">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold text-[var(--color-primary)]">
                    #{item.booking_id}
                  </span>
                  <PriorityBadge usage={item.usage} />
                  <span className="text-[12px] text-[var(--color-text-secondary)]">
                    {item.room_code} · {item.building_name}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[var(--color-text-secondary)]">
                  {formatSlot(item.start_at, item.end_at)} · {item.requester_name}
                  {item.requester_entity_name
                    ? ` (${item.requester_entity_name})`
                    : ''}
                </p>
              </div>
              <Link
                to="/arbitrages"
                className="shrink-0 rounded text-[12px] font-medium text-[var(--color-primary)] hover:underline"
              >
                Arbitrer
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
