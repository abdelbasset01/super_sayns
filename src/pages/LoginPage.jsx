import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BrandLockup from '../components/auth/BrandLockup'
import Button from '../components/ui/Button'
import { FormField, TextInput } from '../components/ui/FormField'
import ThemeToggle from '../components/ui/ThemeToggle'
import { useAuth } from '../context/AuthContext'
import { DEMO_ACCOUNTS, getDemoCredentials } from '../lib/api'
import { getRoleHomePath } from '../lib/roleRoutes'

function authModeFor(identifier) {
  return identifier.trim().includes('@') ? 'email' : 'matricule'
}

export default function LoginPage() {
  const navigate = useNavigate()
  const { signIn, authNotice, clearAuthNotice } = useAuth()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submitCredentials = async (credentials) => {
    if (submitting) return
    setError('')
    clearAuthNotice()
    setSubmitting(true)
    try {
      const profile = await signIn({
        authMode: authModeFor(credentials.identifier),
        identifier: credentials.identifier,
        password: credentials.password,
      })
      navigate(getRoleHomePath(profile?.role), { replace: true })
    } catch (err) {
      setError(
        err.message ||
          'Connexion impossible. Vérifiez vos identifiants et réessayez.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    submitCredentials({ identifier, password })
  }

  const handleDemoLogin = (accountId) => {
    const credentials = getDemoCredentials(accountId)
    setIdentifier(credentials.identifier)
    setPassword(credentials.password)
    submitCredentials(credentials)
  }

  const handleIdentifierChange = (event) => {
    setIdentifier(event.target.value)
    if (error) setError('')
    if (authNotice) clearAuthNotice()
  }

  const handlePasswordChange = (event) => {
    setPassword(event.target.value)
    if (error) setError('')
    if (authNotice) clearAuthNotice()
  }

  const alertMessage = error || authNotice

  return (
    <div className="relative flex min-h-screen flex-col justify-center bg-[var(--color-bg-app)] px-3 py-8 sm:px-6">
      <ThemeToggle className="absolute top-3 left-3 sm:top-5 sm:left-5" />
      <main className="mx-auto w-full max-w-md">
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 sm:p-6">
          <BrandLockup />

          <div className="mt-5 border-t border-[var(--color-border)] pt-5">
            <h1 className="text-center text-base font-semibold text-[var(--color-text-primary)]">
              Connexion
            </h1>
            <p className="mt-1 text-center text-xs text-[var(--color-text-secondary)]">
              Accédez à votre espace avec votre compte universitaire.
            </p>
          </div>

          {alertMessage && (
            <div
              role="alert"
              className="mt-4 rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2 text-left text-xs text-[var(--color-status-danger-text)]"
            >
              {alertMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <FormField
              label="Email universitaire ou matricule"
              htmlFor="login-identifier"
              required
            >
              <TextInput
                id="login-identifier"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={identifier}
                onChange={handleIdentifierChange}
                placeholder="prenom.nom@univ-annaba.dz ou 202431048215"
                required
              />
            </FormField>

            <FormField label="Mot de passe" htmlFor="login-password" required>
              <TextInput
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={handlePasswordChange}
                placeholder="••••••••"
                required
              />
            </FormField>

            <Button
              type="submit"
              variant="primary"
              disabled={submitting}
              className="w-full"
            >
              {submitting ? 'Connexion...' : 'Se connecter'}
            </Button>
          </form>

          <details className="group mt-4 rounded border border-[var(--color-border)]">
            <summary className="cursor-pointer rounded px-3 py-2 text-left text-xs font-medium text-[var(--color-text-primary)] marker:text-[var(--color-text-muted)] hover:bg-[var(--color-bg-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]">
              Comptes de démonstration
            </summary>
            <div className="border-t border-[var(--color-border)] p-3">
              <p className="text-left text-[11px] text-[var(--color-text-muted)]">
                Un clic remplit les identifiants et ouvre le tableau de bord
                correspondant.
              </p>
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => handleDemoLogin(account.id)}
                    disabled={submitting}
                    className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2.5 py-2 text-left text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--color-bg-hover)] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                  >
                    {account.label}
                  </button>
                ))}
              </div>
            </div>
          </details>

          <p className="mt-4 border-t border-[var(--color-border)] pt-3 text-left text-[11px] text-[var(--color-text-muted)]">
            Votre rôle est déterminé automatiquement à partir de votre profil
            universitaire. Vous n’avez pas à le choisir.
          </p>
        </div>
      </main>
    </div>
  )
}
