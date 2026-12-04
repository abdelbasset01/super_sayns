import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { GuestOnly, RequireAuth, RoleRoute } from './components/auth/RouteGuards'
import { AuthProvider, useAuth } from './context/AuthContext'
import AppLayout from './layouts/AppLayout'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/LoginPage'
import MaintenancePage from './pages/MaintenancePage'
import ModulePlaceholderPage from './pages/ModulePlaceholderPage'
import MyBookingsPage from './pages/MyBookingsPage'
import NotFoundPage from './pages/NotFoundPage'
import NotificationsPage from './pages/NotificationsPage'
import ReportBreakdownPage from './pages/ReportBreakdownPage'
import RequestsPage from './pages/RequestsPage'
import RoomsPage from './pages/RoomsPage'
import TimetablePage from './pages/TimetablePage'

const ROLE_ROUTES = [
  {
    path: 'rechercher-salle',
    allowedRoles: ['etudiant', 'enseignant'],
    element: <RoomsPage />,
  },
  {
    path: 'mes-reservations',
    allowedRoles: ['etudiant', 'enseignant'],
    element: <MyBookingsPage />,
  },
  {
    path: 'signaler-panne',
    allowedRoles: [
      'etudiant',
      'enseignant',
      'ats',
      'chef_departement',
      'rectorat',
    ],
    element: <ReportBreakdownPage />,
  },
  {
    path: 'calendrier',
    allowedRoles: ['enseignant', 'chef_departement', 'ats', 'rectorat'],
    element: <TimetablePage />,
  },
  {
    path: 'affectation-cours',
    allowedRoles: ['chef_departement'],
    element: (
      <ModulePlaceholderPage
        title="Affectation des cours"
        description="Attribution des salles aux enseignements du département."
      />
    ),
  },
  {
    path: 'salles-departement',
    allowedRoles: ['chef_departement'],
    element: (
      <ModulePlaceholderPage
        title="Salles du département"
        description="Liste et plan par bâtiment des salles affectées au département."
      />
    ),
  },
  {
    path: 'demandes-a-valider',
    allowedRoles: ['chef_departement', 'ats'],
    element: <RequestsPage />,
  },
  {
    path: 'arbitrages',
    allowedRoles: ['chef_departement', 'ats'],
    element: (
      <ModulePlaceholderPage
        title="Arbitrages"
        description="Traitement des conflits de priorité entre demandes et réservations existantes."
      />
    ),
  },
  {
    path: 'salles',
    allowedRoles: ['ats', 'rectorat'],
    element: (
      <ModulePlaceholderPage
        title="Salles"
        description="Référentiel global des salles de l’université."
      />
    ),
  },
  {
    path: 'maintenance',
    allowedRoles: ['ats'],
    element: <MaintenancePage />,
  },
  {
    path: 'regles-priorite',
    allowedRoles: ['rectorat'],
    element: (
      <ModulePlaceholderPage
        title="Règles de priorité"
        description="Configuration de l’ordre de priorité des usages universitaires."
      />
    ),
  },
]

function AppRoutes() {
  const { user } = useAuth()
  const activeRole = user?.role

  return (
    <Routes>
      <Route
        path="/connexion"
        element={
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        }
      />

      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="notifications" element={<NotificationsPage />} />

        {ROLE_ROUTES.filter(
          (r) => !activeRole || r.allowedRoles.includes(activeRole),
        ).map((r) => (
          <Route
            key={r.path}
            path={r.path}
            element={
              <RoleRoute allowedRoles={r.allowedRoles}>{r.element}</RoleRoute>
            }
          />
        ))}

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  )
}
