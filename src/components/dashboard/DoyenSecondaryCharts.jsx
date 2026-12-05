import { Table2 } from 'lucide-react'
import DonutChart from '../ui/DonutChart'
import {
  colorizeOccupancy,
  entityLabel,
  formatHours,
  formatInt,
  formatNumber,
  shortEntityName,
} from './doyenUtils'

const CARD_CLASS =
  'doyen-fade-in flex h-full flex-col rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-22px_rgba(16,24,40,0.35)] sm:p-6'

function EmptyBox({ message }) {
  return (
    <div className="flex min-h-[180px] flex-1 items-center justify-center rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-4 text-center text-[13px] text-[var(--color-text-secondary)]">
      {message}
    </div>
  )
}

export function DoyenHoursDonutCard({ occupancy = [] }) {
  const rows = colorizeOccupancy(occupancy)
  const totalHours = rows.reduce(
    (sum, row) => sum + (Number(row.booked_hours) || 0),
    0,
  )
  const segments = rows
    .filter((row) => Number(row.booked_hours) > 0)
    .map((row) => ({
      label: shortEntityName(entityLabel(row)),
      value: Number(row.booked_hours),
      color: row.color,
    }))

  return (
    <section
      aria-labelledby="doyen-hours-title"
      className={CARD_CLASS}
    >
      <header className="text-start">
        <h2
          id="doyen-hours-title"
          className="text-base font-semibold text-[var(--color-text-primary)]"
        >
          Heures confirmées par département
        </h2>
        <p className="mt-1 text-[13px] text-[var(--color-text-secondary)]">
          Répartition des {formatHours(totalHours)} confirmées cette semaine.
        </p>
      </header>

      <div className="mt-5 flex flex-1 items-center">
        {totalHours > 0 ? (
          <DonutChart
            segments={segments}
            size={150}
            thickness={26}
            centerLabel="Heures"
            centerValue={formatHours(totalHours)}
            ariaLabel={`Répartition des heures confirmées par département, total ${formatHours(totalHours)}`}
            formatValue={(value) => `${formatNumber(value)} h`}
          />
        ) : (
          <EmptyBox message="Aucune heure confirmée cette semaine." />
        )}
      </div>
    </section>
  )
}

export function DoyenRoomsByDepartmentCard({ occupancy = [] }) {
  const rows = colorizeOccupancy(occupancy)
  const totalRooms = rows.reduce(
    (sum, row) => sum + (Number(row.room_count) || 0),
    0,
  )
  const maxRooms = Math.max(
    1,
    ...rows.map((row) => Number(row.room_count) || 0),
  )

  return (
    <section
      aria-labelledby="doyen-rooms-title"
      className={CARD_CLASS}
    >
      <header className="text-start">
        <h2
          id="doyen-rooms-title"
          className="text-base font-semibold text-[var(--color-text-primary)]"
        >
          Salles par département
        </h2>
        <p className="mt-1 text-[13px] text-[var(--color-text-secondary)]">
          {formatInt(totalRooms)} salles réparties sur {rows.length} entité
          {rows.length > 1 ? 's' : ''}.
        </p>
      </header>

      {rows.length === 0 ? (
        <div className="mt-5 flex flex-1">
          <EmptyBox message="Aucune salle rattachée à la faculté." />
        </div>
      ) : (
        <>
          <div className="mt-5 flex items-end gap-3 sm:gap-4" style={{ height: 170 }}>
            {rows.map((row) => {
              const count = Number(row.room_count) || 0
              const barHeight = Math.max(
                count > 0 ? 4 : 0,
                Math.round((count / maxRooms) * 132),
              )
              return (
                <div
                  key={row.entity_id}
                  className="flex h-full flex-1 flex-col items-center justify-end"
                >
                  <span className="mb-1 text-[11px] font-semibold tabular-nums text-[var(--color-text-primary)]">
                    {formatInt(count)}
                  </span>
                  <div
                    role="img"
                    tabIndex={0}
                    aria-label={`${entityLabel(row)} : ${formatInt(count)} salles`}
                    title={`${entityLabel(row)} : ${formatInt(count)} salles`}
                    className="doyen-vbar w-full max-w-[46px] rounded-t-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                    style={{
                      height: `${barHeight}px`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
              )
            })}
          </div>

          <div className="mt-2 flex gap-3 sm:gap-4">
            {rows.map((row) => (
              <p
                key={row.entity_id}
                className="flex-1 truncate text-center text-[11px] text-[var(--color-text-secondary)]"
                title={entityLabel(row)}
              >
                {shortEntityName(entityLabel(row))}
              </p>
            ))}
          </div>

          <details className="mt-4">
            <summary className="inline-flex cursor-pointer items-center gap-1.5 rounded text-[11px] font-medium text-[var(--color-primary)] hover:underline">
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              Afficher les données sous forme de tableau
            </summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[320px] border-collapse text-[12px]">
                <caption className="sr-only">
                  Nombre de salles par département
                </caption>
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-[11px] uppercase tracking-wide text-[var(--color-text-muted)]">
                    <th scope="col" className="py-2 pe-3 text-start font-semibold">
                      Département
                    </th>
                    <th scope="col" className="py-2 text-end font-semibold">
                      Salles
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
                      <td className="py-2 text-end tabular-nums text-[var(--color-text-secondary)]">
                        {formatInt(row.room_count)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  )
}
