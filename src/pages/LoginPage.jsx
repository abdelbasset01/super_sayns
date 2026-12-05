import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import Button from '../components/ui/Button'
import { FormField, TextInput } from '../components/ui/FormField'
import { useAuth } from '../context/AuthContext'
import { BRAND_CONFIG, ENTRY_GROUPS, getDemoCredentials } from '../lib/api'
import { getRoleHomePath } from '../lib/roleRoutes'

export default function LoginPage() {
  const navigate = useNavigate()
  const { signIn, authNotice, clearAuthNotice } = useAuth()

  const [selectedEntry, setSelectedEntry] = useState(null)
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSelectEntry = (entry) => {
    setSelectedEntry(entry)
    setIdentifier('')
    setPassword('')
    setError('')
    clearAuthNotice()
  }

  const handleFillDemo = (adminRole = 'chef_departement') => {
    if (!selectedEntry) return
    const creds = getDemoCredentials(selectedEntry.id, adminRole)
    setIdentifier(creds.identifier)
    setPassword(creds.password)
    setError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!selectedEntry) return
    setError('')
    setSubmitting(true)
    try {
      const profile = await signIn({
        authMode: selectedEntry.authMode,
        identifier,
        password,
      })
      navigate(getRoleHomePath(profile?.role), { replace: true })
    } catch (err) {
      setError(err.message || 'Échec de la connexion.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[var(--color-bg-app)] px-3 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 sm:p-6">
        {/* En-tête institutionnel */}
        <div className="flex items-center gap-3 border-b-2 border-[var(--color-accent)] pb-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-0.5">
            <img
              src="/logo.png"
              alt={BRAND_CONFIG.universityName}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0 text-left">
            <p className="text-sm font-semibold text-[var(--color-text-primary)]">
              {BRAND_CONFIG.universityName}
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {BRAND_CONFIG.subtitle}
            </p>
          </div>
        </div>

        {authNotice && (
          <div
            role="alert"
            className="mt-4 rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2 text-left text-xs text-[var(--color-status-danger-text)]"
          >
            {authNotice}
          </div>
        )}

        {!selectedEntry ? (
          <div className="mt-5">
            <h1 className="text-left text-base font-semibold text-[var(--color-text-primary)]">
              Qui êtes-vous ?
            </h1>
            <p className="mt-1 text-left text-xs text-[var(--color-text-secondary)]">
              Sélectionnez votre catégorie pour accéder au formulaire de connexion.
            </p>

            <div className="mt-4 divide-y divide-[var(--color-border)] rounded border border-[var(--color-border)]">
              {ENTRY_GROUPS.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => handleSelectEntry(group)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[var(--color-bg-hover)]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--color-text-primary)]">
                      {group.label}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                      {group.description}
                    </p>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>

            <p className="mt-4 text-left text-[11px] text-[var(--color-text-muted)]">
              L’accès s’effectue uniquement avec un compte universitaire existant.
            </p>
          </div>
        ) : (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => {
                setSelectedEntry(null)
                setError('')
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-primary)] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Changer de profil
            </button>

            <div className="mt-3 text-left">
              <h1 className="text-base font-semibold text-[var(--color-text-primary)]">
                Connexion — {selectedEntry.label}
              </h1>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                {selectedEntry.description}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {error && (
                <div
                  role="alert"
                  className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2 text-xs text-[var(--color-status-danger-text)]"
                >
                  {error}
                </div>
              )}

              <FormField
                label={
                  selectedEntry.authMode === 'matricule'
                    ? 'Matricule'
                    : 'Email universitaire'
                }
                htmlFor="login-identifier"
                required
              >
                <TextInput
                  id="login-identifier"
                  type={
                    selectedEntry.authMode === 'matricule' ? 'text' : 'email'
                  }
                  autoComplete={
                    selectedEntry.authMode === 'matricule'
                      ? 'username'
                      : 'email'
                  }
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    selectedEntry.authMode === 'matricule'
                      ? 'Ex. : 202431048215'
                      : 'prenom.nom@univ-annaba.dz'
                  }
                  required
                />
              </FormField>

              <FormField label="Mot de passe" htmlFor="login-password" required>
                <TextInput
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </FormField>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-left">
                {selectedEntry.id === 'administration' ? (
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <button
                      type="button"
                      onClick={() => handleFillDemo('chef_departement')}
                      className="text-xs font-medium text-[var(--color-primary)] underline"
                    >
                      Compte démo (Chef – Sciences)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFillDemo('chef_medecine')}
                      className="text-xs font-medium text-[var(--color-primary)] underline"
                    >
                      Compte démo (Chef – Médecine)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFillDemo('faculte')}
                      className="text-xs font-medium text-[var(--color-primary)] underline"
                    >
                      Compte démo (Doyen – Sciences)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFillDemo('doyen_medecine')}
                      className="text-xs font-medium text-[var(--color-primary)] underline"
                    >
                      Compte démo (Doyen – Médecine)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFillDemo('rectorat')}
                      className="text-xs font-medium text-[var(--color-primary)] underline"
                    >
                      Compte démo (Rectorat)
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleFillDemo()}
                    className="text-xs font-medium text-[var(--color-primary)] underline"
                  >
                    Compte de démonstration
                  </button>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                disabled={submitting}
                className="w-full"
              >
                {submitting ? 'Connexion...' : 'Se connecter'}
              </Button>
            </form>

            <p className="mt-4 border-t border-[var(--color-border)] pt-3 text-left text-[11px] text-[var(--color-text-muted)]">
              Le rôle attribué après connexion provient exclusivement de votre compte (table profiles).
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
