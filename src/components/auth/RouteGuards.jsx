import { Navigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import NotFoundPage from '../../pages/NotFoundPage'

export function RequireAuth({ children }) {
  const { user, initializing } = useAuth()

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg-app)] text-sm text-[var(--color-text-secondary)]">
        Chargement de la session...
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/connexion" replace />
  }

  return children
}

export function GuestOnly({ children }) {
  const { user, initializing } = useAuth()

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg-app)] text-sm text-[var(--color-text-secondary)]">
        Chargement...
      </div>
    )
  }

  if (user) {
    return <Navigate to="/" replace />
  }

  return children
}

export function RoleRoute({ allowedRoles, children }) {
  const { user } = useAuth()

  if (!user) {
    return <Navigate to="/connexion" replace />
  }

  if (!allowedRoles.includes(user.role)) {
    return <NotFoundPage />
  }

  return children
}
