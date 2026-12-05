import { useEffect, useState } from 'react'
import DataTable from '../components/ui/DataTable'
import PageHeader from '../components/ui/PageHeader'
import PriorityBadge from '../components/ui/PriorityBadge'
import StatusBadge from '../components/ui/StatusBadge'
import { getMaintenanceCategories, listPriorityRules } from '../lib/api'
import { PRIORITY_LEVELS } from '../lib/priorities'
import {
  URGENCY_RESPONSE_LABEL,
  urgencyLabel,
  urgencyTone,
} from '../lib/ticketPriority'

export default function PriorityRulesPage() {
  const [bookingRules, setBookingRules] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([listPriorityRules(), getMaintenanceCategories()])
      .then(([rules, cats]) => {
        if (!active) return
        setBookingRules(rules)
        setCategories(cats)
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Impossible de charger les règles.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const bookingRows = (
    bookingRules.length > 0
      ? bookingRules
      : PRIORITY_LEVELS.map((p) => ({ usage: p.usage, rank: p.rank }))
  ).map((rule) => {
    const meta = PRIORITY_LEVELS.find((p) => p.usage === rule.usage)
    return {
      rank: rule.rank,
      usage: rule.usage,
      label: meta?.label || rule.usage,
      description: meta?.description || '',
    }
  })

  const bookingColumns = [
    {
      key: 'rank',
      label: 'Rang',
      render: (row) => (
        <span className="font-semibold tabular-nums text-[var(--color-primary)]">
          n° {row.rank}
        </span>
      ),
    },
    {
      key: 'usage',
      label: 'Type d’usage',
      render: (row) => <PriorityBadge usage={row.usage} />,
    },
    {
      key: 'description',
      label: 'Règle d’arbitrage',
      render: (row) => (
        <span className="text-[var(--color-text-secondary)]">
          {row.description}
        </span>
      ),
    },
  ]

  const categoryColumns = [
    {
      key: 'priority_rank',
      label: 'Rang',
      render: (row) => (
        <span className="font-semibold tabular-nums text-[var(--color-primary)]">
          n° {row.priority_rank}
        </span>
      ),
    },
    {
      key: 'name_fr',
      label: 'Catégorie de panne',
      render: (row) => (
        <span className="font-medium text-[var(--color-text-primary)]">
          {row.name_fr}
        </span>
      ),
    },
    {
      key: 'default_urgency',
      label: 'Urgence automatique',
      render: (row) => (
        <StatusBadge
          label={urgencyLabel(row.default_urgency)}
          tone={urgencyTone(row.default_urgency)}
        />
      ),
    },
    {
      key: 'target_response_hours',
      label: 'Délai cible',
      render: (row) => (
        <span className="text-[var(--color-text-secondary)]">
          {URGENCY_RESPONSE_LABEL[row.default_urgency] ||
            `${row.target_response_hours} h`}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Règles de priorité"
        subtitle="Hiérarchie officielle d’arbitrage des réservations et grille automatique d’urgence des pannes."
      />

      {error && (
        <div
          role="alert"
          className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-4 py-2.5 text-left text-xs text-[var(--color-status-danger-text)]"
        >
          {error}
        </div>
      )}

      <section className="space-y-2 text-left">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Priorités de réservation des salles (RE-04)
        </h2>
        <p className="text-xs text-[var(--color-text-secondary)]">
          Une demande de rang plus élevé (1 &gt; 5) sur un créneau déjà occupé déclenche automatiquement un arbitrage.
        </p>
        <DataTable
          columns={bookingColumns}
          rows={bookingRows}
          keyField="usage"
          loading={loading}
          minWidthClass="min-w-[540px]"
        />
      </section>

      <section className="space-y-2 text-left">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Priorités automatiques de maintenance par catégorie
        </h2>
        <p className="text-xs text-[var(--color-text-secondary)]">
          L’urgence et le délai cible sont calculés côté serveur selon la catégorie sélectionnée (exception : verre cassé / danger immédiat escaladé en rang 1 Critique).
        </p>
        <DataTable
          columns={categoryColumns}
          rows={categories}
          keyField="id"
          loading={loading}
          minWidthClass="min-w-[580px]"
          emptyTitle="Aucune catégorie configurée"
        />
      </section>
    </div>
  )
}
