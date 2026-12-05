import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import SplashGate from './components/auth/SplashGate'
import { GuestOnly, RequireAuth, RoleRoute } from './components/auth/RouteGuards'
import { AuthProvider, useAuth } from './context/AuthContext'
import AppLayout from './layouts/AppLayout'
import ApiIntegrationsPage from './pages/ApiIntegrationsPage'
import ArbitragesPage from './pages/ArbitragesPage'
import CalendarPage from './pages/CalendarPage'
import DashboardPage from './pages/DashboardPage'
import DepartmentCoursesPage from './pages/DepartmentCoursesPage'
import DepartmentRoomsPage from './pages/DepartmentRoomsPage'
import LoginPage from './pages/LoginPage'
import MaintenancePage from './pages/MaintenancePage'
import ManageRoomsPage from './pages/ManageRoomsPage'
import ModulePlaceholderPage from './pages/ModulePlaceholderPage'
import MyBookingsPage from './pages/MyBookingsPage'
import NotificationsPage from './pages/NotificationsPage'
import ReportBreakdownPage from './pages/ReportBreakdownPage'
import RequestsPage from './pages/RequestsPage'
import RoomDistributionPage from './pages/RoomDistributionPage'
import RoomsPage from './pages/RoomsPage'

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
    allowedRoles: ['etudiant', 'enseignant', 'chef_departement', 'rectorat'],
    element: <ReportBreakdownPage />,
  },
  {
    path: 'calendrier',
    allowedRoles: ['enseignant', 'chef_departement', 'ats', 'faculte', 'rectorat'],
    element: <CalendarPage />,
  },
  {
    path: 'repartition-salles',
    allowedRoles: ['faculte', 'rectorat'],
    element: <RoomDistributionPage />,
  },
  {
    path: 'affectation-cours',
    allowedRoles: ['chef_departement'],
    element: <DepartmentCoursesPage />,
  },
  {
    path: 'salles-departement',
    allowedRoles: ['chef_departement'],
    element: <DepartmentRoomsPage />,
  },
  {
    path: 'demandes-a-valider',
    allowedRoles: ['chef_departement', 'ats', 'faculte'],
    element: <RequestsPage />,
  },
  {
    path: 'arbitrages',
    allowedRoles: ['ats', 'chef_departement', 'faculte', 'rectorat'],
    element: <ArbitragesPage />,
  },
  {
    path: 'salles',
    allowedRoles: ['ats', 'faculte', 'rectorat'],
    element: <ManageRoomsPage />,
  },
  {
    path: 'maintenance',
    allowedRoles: ['ats', 'chef_departement', 'rectorat'],
    element: <MaintenancePage />,
  },
  {
    path: 'api-integrations',
    allowedRoles: ['ats', 'chef_departement', 'faculte', 'rectorat'],
    element: <ApiIntegrationsPage />,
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

        <Route path="*" element={<Navigate to="/connexion" replace />} />
      </Route>

      <Route path="*" element={<Navigate to="/connexion" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <SplashGate>
          <AppRoutes />
        </SplashGate>
      </BrowserRouter>
    </AuthProvider>
  )
}
