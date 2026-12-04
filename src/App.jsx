import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { GuestOnly, RequireAuth, RoleRoute } from './components/auth/RouteGuards'
import { AuthProvider } from './context/AuthContext'
import AppLayout from './layouts/AppLayout'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/LoginPage'
import ModulePlaceholderPage from './pages/ModulePlaceholderPage'
import NotificationsPage from './pages/NotificationsPage'
import ReportBreakdownPage from './pages/ReportBreakdownPage'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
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

            {/* Étudiant & Enseignant */}
            <Route
              path="rechercher-salle"
              element={
                <RoleRoute allowedRoles={['etudiant', 'enseignant']}>
                  <ModulePlaceholderPage
                    title="Rechercher une salle"
                    description="Recherche des salles disponibles par créneau, capacité et équipement."
                  />
                </RoleRoute>
              }
            />
            <Route
              path="mes-reservations"
              element={
                <RoleRoute allowedRoles={['etudiant', 'enseignant']}>
                  <ModulePlaceholderPage
                    title="Mes réservations"
                    description="Suivi de vos demandes et réservations confirmées."
                  />
                </RoleRoute>
              }
            />
            <Route
              path="signaler-panne"
              element={
                <RoleRoute
                  allowedRoles={[
                    'etudiant',
                    'enseignant',
                    'ats',
                    'chef_departement',
                    'rectorat',
                  ]}
                >
                  <ReportBreakdownPage />
                </RoleRoute>
              }
            />

            {/* Enseignant, Chef de département, ATS, Rectorat */}
            <Route
              path="calendrier"
              element={
                <RoleRoute
                  allowedRoles={[
                    'enseignant',
                    'chef_departement',
                    'ats',
                    'rectorat',
                  ]}
                >
                  <ModulePlaceholderPage
                    title="Calendrier"
                    description="Planning d’occupation des salles (jour, semaine, mois)."
                  />
                </RoleRoute>
              }
            />

            {/* Chef de département */}
            <Route
              path="affectation-cours"
              element={
                <RoleRoute allowedRoles={['chef_departement']}>
                  <ModulePlaceholderPage
                    title="Affectation des cours"
                    description="Attribution des salles aux enseignements du département."
                  />
                </RoleRoute>
              }
            />
            <Route
              path="salles-departement"
              element={
                <RoleRoute allowedRoles={['chef_departement']}>
                  <ModulePlaceholderPage
                    title="Salles du département"
                    description="Liste et plan par bâtiment des salles affectées au département."
                  />
                </RoleRoute>
              }
            />

            {/* Chef de département & ATS */}
            <Route
              path="demandes-a-valider"
              element={
                <RoleRoute allowedRoles={['chef_departement', 'ats']}>
                  <ModulePlaceholderPage
                    title="Demandes à valider"
                    description="Validation ou refus motivé des demandes de réservation en attente."
                  />
                </RoleRoute>
              }
            />
            <Route
              path="arbitrages"
              element={
                <RoleRoute allowedRoles={['chef_departement', 'ats']}>
                  <ModulePlaceholderPage
                    title="Arbitrages"
                    description="Traitement des conflits de priorité entre demandes et réservations existantes."
                  />
                </RoleRoute>
              }
            />

            {/* ATS & Rectorat */}
            <Route
              path="salles"
              element={
                <RoleRoute allowedRoles={['ats', 'rectorat']}>
                  <ModulePlaceholderPage
                    title="Salles"
                    description="Référentiel global des salles de l’université."
                  />
                </RoleRoute>
              }
            />

            {/* ATS */}
            <Route
              path="maintenance"
              element={
                <RoleRoute allowedRoles={['ats']}>
                  <ModulePlaceholderPage
                    title="Maintenance"
                    description="Suivi des pannes signalées et planification des interventions."
                  />
                </RoleRoute>
              }
            />

            {/* Rectorat */}
            <Route
              path="regles-priorite"
              element={
                <RoleRoute allowedRoles={['rectorat']}>
                  <ModulePlaceholderPage
                    title="Règles de priorité"
                    description="Configuration de l’ordre de priorité des usages universitaires."
                  />
                </RoleRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
