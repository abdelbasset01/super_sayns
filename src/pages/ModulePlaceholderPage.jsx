import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'
import PageHeader from '../components/ui/PageHeader'

export default function ModulePlaceholderPage({ title, description }) {
  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        subtitle={description}
        actions={
          <Link to="/">
            <Button variant="secondary" size="sm">
              Retour au tableau de bord
            </Button>
          </Link>
        }
      />

      <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 text-left">
        <p className="text-sm font-medium text-[var(--color-text-primary)]">
          Module réservé à l’étape suivante
        </p>
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
          La route et le contrôle d’accès pour ce module sont actifs. Les écrans métiers complets seront activés dans la phase suivante.
        </p>
        <div className="mt-4">
          <Button variant="primary" size="sm" disabled>
            Bientôt disponible
          </Button>
        </div>
      </div>
    </div>
  )
}
