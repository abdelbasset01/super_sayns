import { AlertTriangle } from 'lucide-react'
import { PRIORITY_LEVELS } from '../../lib/priorities'

const USAGE_SWATCHES = {
  cours: 'bg-[#E8F1EB] border border-[#1F6B3F]',
  examen: 'bg-[#FCECEC] border border-[#B3261E]',
  evenement: 'bg-[#EBF0F8] border border-[#2E589E]',
  reunion: 'bg-[#FCF4E6] border border-[#B87314]',
  libre: 'bg-[#EEF1F0] border border-[#6B7570]',
}

const STATUS_BORDERS = [
  {
    key: 'confirmee',
    label: 'Confirmée (bordure pleine)',
    sampleClass: 'border-[1.5px] border-solid border-[var(--color-text-primary)]',
  },
  {
    key: 'en_attente',
    label: 'En attente (pointillés longs)',
    sampleClass: 'border-[1.5px] border-dashed border-[var(--color-text-primary)]',
  },
  {
    key: 'arbitrage',
    label: 'Arbitrage (pointillés courts)',
    sampleClass: 'border-2 border-dotted border-[var(--color-text-primary)]',
  },
]

export default function CalendarLegend() {
  return (
    <section
      aria-label="Légende du calendrier"
      className="space-y-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-3.5 py-2.5 text-left text-[11px] text-[var(--color-text-secondary)]"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="font-semibold text-[var(--color-text-primary)]">
          Types d’usage :
        </span>
        {PRIORITY_LEVELS.map((level) => (
          <span key={level.usage} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-3 w-3 rounded-xs ${USAGE_SWATCHES[level.usage] || USAGE_SWATCHES.libre}`}
            />
            <span>
              {level.rank} – {level.label}
            </span>
          </span>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--color-border)] pt-2">
        <span className="font-semibold text-[var(--color-text-primary)]">
          Statuts :
        </span>
        {STATUS_BORDERS.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-3 w-5 rounded-xs bg-[var(--color-bg-surface)] ${item.sampleClass}`}
            />
            <span>{item.label}</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1 text-[var(--color-accent)]">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Impactée par maintenance</span>
        </span>
      </div>
    </section>
  )
}
