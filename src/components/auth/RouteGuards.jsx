import { Navigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { getRoleHomePath, isPathAllowed } from '../../lib/roleRoutes'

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
    return <Navigate to={getRoleHomePath(user.role)} replace />
  }

  return children
}

// Route-level permission check. A forbidden URL (typed manually or reached
// after a role change) is redirected to the role's own landing page.
export function RequireRole({ path, children }) {
  const { user } = useAuth()

  if (!user) {
    return <Navigate to="/connexion" replace />
  }

  if (!isPathAllowed(user.role, path)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />
  }

  return children
}
