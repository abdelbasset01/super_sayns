import { Building2, Clock3, Gauge, ShieldAlert } from 'lucide-react'
import StatusBadge from '../ui/StatusBadge'
import {
  computeKpis,
  formatHours,
  formatInt,
  formatPercent,
  formatWeek,
} from './doyenUtils'

const CARD_CLASS =
  'doyen-fade-in rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-22px_rgba(16,24,40,0.35)]'

function KpiIcon({ icon: Icon, tone = 'primary' }) {
  const tones = {
    primary:
      'bg-[var(--color-primary-soft)] text-[var(--color-primary)]',
    warning:
      'bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)]',
  }
  return (
    <span
      aria-hidden="true"
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${tones[tone] || tones.primary}`}
    >
      <Icon className="h-4 w-4" />
    </span>
  )
}

function KpiLabel({ children }) {
  return (
    <p className="text-[13px] font-medium leading-snug text-[var(--color-text-secondary)]">
      {children}
    </p>
  )
}

export default function DoyenKpiCards({
  occupancy = [],
  arbitrages = [],
  maintenance = [],
  weekStart,
}) {
  const kpis = computeKpis(occupancy, arbitrages, maintenance)
  const week = formatWeek(weekStart)
  const arbitrationsClear = kpis.arbitrationCount === 0
  const maintenanceClear = kpis.maintenanceCount === 0

  return (
    <section aria-label="Indicateurs clés de la faculté">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {/* Total rooms */}
        <article className={CARD_CLASS}>
          <div className="flex items-start justify-between gap-3">
            <KpiLabel>Salles de la faculté</KpiLabel>
            <KpiIcon icon={Building2} />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-[var(--color-text-primary)]">
            {formatInt(kpis.totalRooms)}
          </p>
          <p className="mt-1 text-[13px] text-[var(--color-text-secondary)]">
            {formatInt(kpis.departmentCount)} département
            {kpis.departmentCount > 1 ? 's' : ''} + usage commun
          </p>
        </article>

        {/* Confirmed hours this week */}
        <article className={CARD_CLASS}>
          <div className="flex items-start justify-between gap-3">
            <KpiLabel>Heures confirmées cette semaine</KpiLabel>
            <KpiIcon icon={Clock3} />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-[var(--color-text-primary)]">
            {formatHours(kpis.totalHours)}
          </p>
          <p className="mt-1 text-[13px] text-[var(--color-text-secondary)]">
            {week ? `Semaine du ${week}` : 'Dimanche – Jeudi'}
          </p>
        </article>

        {/* Weighted global occupancy */}
        <article className={CARD_CLASS}>
          <div className="flex items-start justify-between gap-3">
            <KpiLabel>Taux d’occupation global</KpiLabel>
            <KpiIcon icon={Gauge} />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-[var(--color-text-primary)]">
            {formatPercent(kpis.globalOccupancy)}
          </p>
          <p className="mt-1 text-[13px] text-[var(--color-text-secondary)]">
            Sur {formatInt(kpis.totalCapacity)} h de capacité hebdomadaire
          </p>
        </article>

        {/* Attention points: arbitrations + maintenance */}
        <article className={CARD_CLASS}>
          <div className="flex items-start justify-between gap-3">
            <KpiLabel>Points d’attention</KpiLabel>
            <KpiIcon
              icon={ShieldAlert}
              tone={arbitrationsClear && maintenanceClear ? 'primary' : 'warning'}
            />
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div>
              <p className="text-3xl font-semibold tracking-tight tabular-nums text-[var(--color-text-primary)]">
                {formatInt(kpis.arbitrationCount)}
              </p>
              <p className="mt-1 text-[13px] text-[var(--color-text-secondary)]">
                Arbitrage{kpis.arbitrationCount > 1 ? 's' : ''} en attente
              </p>
            </div>
            <StatusBadge
              tone={arbitrationsClear ? 'success' : 'warning'}
              label={arbitrationsClear ? 'Tout est traité' : 'À traiter'}
            />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3">
            <span className="text-[13px] text-[var(--color-text-secondary)]">
              Salles en maintenance
            </span>
            <span className="flex items-center gap-2">
              <strong className="text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                {formatInt(kpis.maintenanceCount)}
              </strong>
              <StatusBadge
                tone={maintenanceClear ? 'success' : 'warning'}
                label={maintenanceClear ? 'Aucune' : 'À suivre'}
              />
            </span>
          </div>
        </article>
      </div>
    </section>
  )
}
