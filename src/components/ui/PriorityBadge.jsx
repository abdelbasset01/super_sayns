import { getPriorityByUsage } from '../../lib/priorities'

export default function PriorityBadge({ usage, showRank = true }) {
  const meta = getPriorityByUsage(usage)

  return (
    <span
      title={meta.description}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-[18px] tabular-nums ${meta.badgeClass}`}
    >
      {showRank ? `${meta.rank} – ${meta.label}` : meta.label}
    </span>
  )
}
