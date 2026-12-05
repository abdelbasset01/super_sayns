import { Link } from 'react-router-dom'
import { Wrench } from 'lucide-react'
import StatusBadge from '../ui/StatusBadge'
import { formatInt, levelLabel } from './doyenUtils'

export default function DoyenMaintenancePanel({ rooms = [] }) {
  const count = rooms.length

  return (
    <section
      aria-labelledby="doyen-maintenance-title"
      className="doyen-fade-in rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-22px_rgba(16,24,40,0.35)] sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2
            id="doyen-maintenance-title"
            className="text-base font-semibold text-[var(--color-text-primary)]"
          >
            Salles actuellement en maintenance
          </h2>
          <span
            className="rounded-full bg-[var(--color-status-warning-bg)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--color-status-warning-text)]"
            aria-label={`${count} salle${count > 1 ? 's' : ''} en maintenance`}
          >
            {formatInt(count)}
          </span>
        </div>
        <Link
          to="/salles"
          className="rounded text-[12px] font-medium text-[var(--color-primary)] hover:underline"
        >
          Voir le registre des salles
        </Link>
      </header>

      {count === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 py-8 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--color-bg-surface)] text-[var(--color-primary)]">
            <Wrench className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-[var(--color-text-primary)]">
            Aucune salle en maintenance
          </p>
          <p className="max-w-md text-[13px] text-[var(--color-text-secondary)]">
            Toutes les salles de la faculté sont opérationnelles.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[13px]">
            <caption className="sr-only">
              Salles actuellement en maintenance dans la faculté
            </caption>
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[11px] uppercase tracking-wide text-[var(--color-text-muted)]">
                <th scope="col" className="py-2 pe-3 text-start font-semibold">
                  Salle
                </th>
                <th scope="col" className="py-2 pe-3 text-start font-semibold">
                  Bâtiment &amp; niveau
                </th>
                <th scope="col" className="py-2 pe-3 text-start font-semibold">
                  Propriétaire
                </th>
                <th scope="col" className="py-2 text-start font-semibold">
                  Statut
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {rooms.map((room) => (
                <tr key={room.id}>
                  <th scope="row" className="py-2.5 pe-3 text-start">
                    <Link
                      to="/salles"
                      className="rounded font-semibold text-[var(--color-primary)] hover:underline"
                    >
                      {room.code}
                    </Link>
                  </th>
                  <td className="py-2.5 pe-3 text-[var(--color-text-secondary)]">
                    {room.building_name} ({levelLabel(room.level)})
                  </td>
                  <td className="py-2.5 pe-3 text-[var(--color-text-secondary)]">
                    {room.entity_name || 'Non affectée'}
                  </td>
                  <td className="py-2.5">
                    <StatusBadge label="En maintenance" tone="warning" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
