import { getPriorityByUsage } from '../../lib/priorities'

export default function PriorityBadge({ usage, showRank = true }) {
  const meta = getPriorityByUsage(usage)

  return (
    <span
      title={meta.description}
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums ${meta.badgeClass}`}
    >
      {showRank ? `${meta.rank} – ${meta.label}` : meta.label}
    </span>
  )
}
