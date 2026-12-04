import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'

export default function NotFoundPage() {
  return (
    <div className="mx-auto my-12 max-w-md rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-6 text-left">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
        Erreur 404
      </p>
      <h1 className="mt-1 text-lg font-semibold text-[var(--color-text-primary)]">
        Page introuvable
      </h1>
      <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
        La ressource demandée n’existe pas ou n’est pas disponible.
      </p>
      <div className="mt-4">
        <Link to="/">
          <Button variant="primary" size="sm">
            Retour à l’accueil
          </Button>
        </Link>
      </div>
    </div>
  )
}
