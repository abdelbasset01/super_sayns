import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Bell,
  BookmarkCheck,
  BookOpenCheck,
  Building2,
  CalendarDays,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  Plug,
  Scale,
  Search,
  SlidersHorizontal,
  Wrench,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { BRAND_CONFIG } from '../lib/api'
import {
  getRoleHomePath,
  getRoleNavItems,
  ROLE_LABELS,
} from '../lib/roleRoutes'

const ICON_MAP = {
  LayoutDashboard,
  Search,
  BookmarkCheck,
  AlertTriangle,
  Bell,
  CalendarDays,
  BookOpenCheck,
  Building2,
  FileCheck2,
  Scale,
  Wrench,
  SlidersHorizontal,
  Plug,
}

export default function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, unreadCount, signOut } = useAuth()

  const [mobileMenuPath, setMobileMenuPath] = useState(null)

  const homePath = getRoleHomePath(user?.role)
  const navItems = getRoleNavItems(user?.role)
  const activeNav = navItems.find((item) => item.path === location.pathname)
  const mobileMenuOpen = mobileMenuPath === location.pathname

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setMobileMenuPath(null)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [])

  const handleSignOut = async () => {
    await signOut()
    navigate('/connexion', { replace: true })
  }

  const renderSidebar = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[var(--color-sidebar-bg)] text-[var(--color-sidebar-text)]">
      {/* En-tête de la barre latérale */}
      <div className="flex items-start justify-between gap-2 border-b-2 border-[var(--color-accent)] px-3.5 py-3.5">
        <Link
          to={homePath}
          onClick={() => isMobile && setMobileMenuPath(null)}
          title="Retour au tableau de bord"
          aria-label={`${BRAND_CONFIG.appName} — ${BRAND_CONFIG.universityName} — Retour au tableau de bord`}
          className="group flex min-w-0 items-center gap-2.5 rounded transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--color-border)] bg-white p-0.5">
            <img
              src="/logo.png"
              alt={BRAND_CONFIG.universityName}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0 text-left">
            <p className="flex items-baseline gap-1.5 leading-tight">
              <span className="text-[15px] font-semibold text-white group-hover:underline">
                {BRAND_CONFIG.appName}
              </span>
              <span
                lang="ar"
                dir="rtl"
                className="text-[11px] font-medium text-[var(--color-sidebar-muted)]"
              >
                {BRAND_CONFIG.appNameAr}
              </span>
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--color-sidebar-muted)]">
              {BRAND_CONFIG.universityName}
            </p>
          </div>
        </Link>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuPath(null)}
            aria-label="Fermer le menu"
            className="rounded p-1 text-[var(--color-sidebar-muted)] hover:bg-[var(--color-sidebar-surface)] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Navigation adaptée au rôle */}
      <nav
        aria-label="Navigation principale"
        className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3"
      >
        {navItems.map((item) => {
          const Icon = ICON_MAP[item.icon] || LayoutDashboard
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              onClick={() => isMobile && setMobileMenuPath(null)}
              className={({ isActive }) =>
                `relative flex items-center justify-between gap-2 rounded px-2.5 py-2 text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[var(--color-sidebar-surface)] text-white'
                    : 'text-[var(--color-sidebar-text)] hover:bg-[var(--color-sidebar-surface)]/70 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r bg-[var(--color-accent)]"
                    />
                  )}
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.path === '/notifications' && unreadCount > 0 && (
                    <span className="rounded bg-[var(--color-accent)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                      {unreadCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* Pied de barre latérale */}
      <div className="border-t border-[var(--color-sidebar-border)] px-3.5 py-3 text-left">
        <p className="truncate text-xs font-medium text-white">
          {user?.full_name}
        </p>
        <p className="truncate text-[11px] text-[var(--color-sidebar-muted)]">
          {ROLE_LABELS[user?.role] || user?.role}
        </p>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[var(--color-bg-app)] text-[var(--color-text-primary)]">
      {/* Barre latérale Desktop */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-[var(--color-border)] lg:block">
        {renderSidebar(false)}
      </aside>

      {/* Tiroir mobile (360px+) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navigation"
        >
          <div
            className="fixed inset-0 bg-[var(--color-text-primary)]/45"
            onClick={() => setMobileMenuPath(null)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-[var(--color-border)]">
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Contenu principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barre supérieure */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-bg-surface)] px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuPath(location.pathname)}
              aria-label="Ouvrir le menu de navigation"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <p className="truncate text-left text-sm font-semibold text-[var(--color-text-primary)] sm:text-base">
              {activeNav?.label || 'Page introuvable'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* Cloche de notifications */}
            <Link
              to="/notifications"
              aria-label={`Notifications (${unreadCount} non lues)`}
              className="relative inline-flex h-8 items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2 text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="rounded bg-[var(--color-accent)] px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-white">
                  {unreadCount}
                </span>
              )}
            </Link>

            {/* Nom, faculté et rôle de l'utilisateur */}
            <div className="hidden border-l border-[var(--color-border)] pl-3 text-left sm:block">
              <p className="text-xs font-medium leading-tight text-[var(--color-text-primary)]">
                {user?.full_name}
              </p>
              {user?.faculty_name && (
                <p className="text-[11px] font-medium leading-tight text-[var(--color-primary)]">
                  {user.faculty_name}
                </p>
              )}
              <p className="text-[11px] leading-tight text-[var(--color-text-secondary)]">
                {ROLE_LABELS[user?.role] || user?.role}
              </p>
            </div>

            {/* Bouton déconnexion */}
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Déconnexion"
              className="inline-flex h-8 items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Déconnexion</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-3 py-4 sm:px-6 sm:py-5">
          <div className="mx-auto max-w-[1280px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
