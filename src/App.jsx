import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import SplashGate from './components/auth/SplashGate'
import {
  GuestOnly,
  RequireAuth,
  RequireRole,
} from './components/auth/RouteGuards'
import { AuthProvider, useAuth } from './context/AuthContext'
import AppLayout from './layouts/AppLayout'
import {
  getRoleHomePath,
  roleHasDashboard,
  ROUTE_META,
} from './lib/roleRoutes'
import ApiIntegrationsPage from './pages/ApiIntegrationsPage'
import ArbitragesPage from './pages/ArbitragesPage'
import CalendarPage from './pages/CalendarPage'
import DashboardPage from './pages/DashboardPage'
import DepartmentCoursesPage from './pages/DepartmentCoursesPage'
import DepartmentRoomsPage from './pages/DepartmentRoomsPage'
import LoginPage from './pages/LoginPage'
import MaintenancePage from './pages/MaintenancePage'
import ManageRoomsPage from './pages/ManageRoomsPage'
import MyBookingsPage from './pages/MyBookingsPage'
import NotificationsPage from './pages/NotificationsPage'
import PriorityRulesPage from './pages/PriorityRulesPage'
import ReportBreakdownPage from './pages/ReportBreakdownPage'
import RequestsPage from './pages/RequestsPage'
import RoomDistributionPage from './pages/RoomDistributionPage'
import RoomsPage from './pages/RoomsPage'

// The route guard reads allowed roles from src/lib/roleRoutes.js.
const PAGE_COMPONENTS = {
  '/rechercher-salle': <RoomsPage />,
  '/mes-reservations': <MyBookingsPage />,
  '/signaler-panne': <ReportBreakdownPage />,
  '/calendrier': <CalendarPage />,
  '/demandes-a-valider': <RequestsPage />,
  '/arbitrages': <ArbitragesPage />,
  '/salles': <ManageRoomsPage />,
  '/maintenance': <MaintenancePage />,
  '/salles-departement': <DepartmentRoomsPage />,
  '/affectation-cours': <DepartmentCoursesPage />,
  '/repartition-salles': <RoomDistributionPage />,
  '/regles-priorite': <PriorityRulesPage />,
  '/api-integrations': <ApiIntegrationsPage />,
  '/notifications': <NotificationsPage />,
}

function AppRoutes() {
  const { user } = useAuth()
  const homePath = getRoleHomePath(user?.role)
  const protectedPaths = Object.keys(ROUTE_META).filter((path) => path !== '/')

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
        <Route
          index
          element={
            roleHasDashboard(user?.role) ? (
              <DashboardPage />
            ) : (
              <Navigate to={homePath} replace />
            )
          }
        />

        {protectedPaths.map((path) => (
          <Route
            key={path}
            path={path.replace(/^\//, '')}
            element={
              <RequireRole path={path}>{PAGE_COMPONENTS[path]}</RequireRole>
            }
          />
        ))}

        <Route path="*" element={<Navigate to={homePath} replace />} />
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
