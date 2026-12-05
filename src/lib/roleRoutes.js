// ---------------------------------------------------------------------------
// Central role-based page assignment.
//
// This file is the single source of truth used by:
//   - the sidebar (AppLayout)
//   - the router / guards (App + RouteGuards)
//   - the post-login redirect (LoginPage + GuestOnly)
//
// Add or remove a page for a role here only. The sidebar and the route guard
// are both derived from the same lists.
// ---------------------------------------------------------------------------

export const ROLE_LABELS = {
  etudiant: 'Étudiant',
  enseignant: 'Enseignant',
  ats: 'Personnel ATS',
  chef_departement: 'Chef de département',
  faculte: 'Doyen de la faculté',
  rectorat: 'Rectorat',
}

// Metadata for every page that exists in the application.
export const ROUTE_META = {
  '/': {
    label: 'Tableau de bord',
    icon: 'LayoutDashboard',
  },
  '/rechercher-salle': {
    label: 'Rechercher une salle',
    icon: 'Search',
  },
  '/mes-reservations': {
    label: 'Mes réservations',
    icon: 'BookmarkCheck',
  },
  '/signaler-panne': {
    label: 'Signaler une panne',
    icon: 'AlertTriangle',
  },
  '/calendrier': {
    label: 'Calendrier',
    icon: 'CalendarDays',
  },
  '/demandes-a-valider': {
    label: 'Demandes à valider',
    icon: 'FileCheck2',
  },
  '/arbitrages': {
    label: 'Arbitrages',
    icon: 'Scale',
  },
  '/salles': {
    label: 'Salles',
    icon: 'Building2',
  },
  '/maintenance': {
    label: 'Maintenance',
    icon: 'Wrench',
  },
  '/salles-departement': {
    label: 'Salles du département',
    icon: 'Building2',
  },
  '/affectation-cours': {
    label: 'Affectation des cours',
    icon: 'BookOpenCheck',
  },
  '/repartition-salles': {
    label: 'Répartition des salles',
    icon: 'Building2',
  },
  '/regles-priorite': {
    label: 'Règles de priorité',
    icon: 'SlidersHorizontal',
  },
  '/api-integrations': {
    label: 'API R2 / R6',
    icon: 'Plug',
  },
  '/notifications': {
    label: 'Notifications',
    icon: 'Bell',
  },
}

// Pages each role is allowed to open. Order = sidebar order.
// A page must appear here to be rendered by the router and shown in the menu.
export const ROLE_ROUTE_PATHS = {
  // A1 — Student: book a free-use room + report a breakdown.
  etudiant: [
    '/rechercher-salle',
    '/mes-reservations',
    '/signaler-panne',
    '/notifications',
  ],

  // A2 — Teacher: book a room + report a breakdown + occupancy calendar.
  enseignant: [
    '/rechercher-salle',
    '/calendrier',
    '/mes-reservations',
    '/signaler-panne',
    '/notifications',
  ],

  // A3 — ATS: common-room validation and arbitration, maintenance
  // interventions and notifications.
  ats: [
    '/demandes-a-valider',
    '/arbitrages',
    '/maintenance',
    '/notifications',
  ],

  // N1 — Department head: validate department requests, arbitrate,
  // assign courses and manage the department's rooms. Breakdown reporting
  // stays available to every logged-in profile.
  chef_departement: [
    '/affectation-cours',
    '/salles-departement',
    '/demandes-a-valider',
    '/arbitrages',
    '/calendrier',
    '/maintenance',
    '/signaler-panne',
    '/api-integrations',
    '/notifications',
  ],

  // N2 — Faculty dean: validate common-room requests, arbitrate
  // inter-department conflicts, manage the faculty's rooms and view
  // the faculty dashboard.
  faculte: [
    '/',
    '/demandes-a-valider',
    '/repartition-salles',
    '/arbitrages',
    '/salles',
    '/calendrier',
    '/api-integrations',
    '/notifications',
  ],

  // N3 — Rectorate: priority rules, global view/reports, central property
  // assets, all tickets. Breakdown reporting stays available.
  rectorat: [
    '/',
    '/salles',
    '/arbitrages',
    '/calendrier',
    '/regles-priorite',
    '/maintenance',
    '/signaler-panne',
    '/api-integrations',
    '/notifications',
  ],
}

// Landing page after login and after a forbidden URL.
export const ROLE_HOME = {
  etudiant: '/rechercher-salle',
  enseignant: '/rechercher-salle',
  ats: '/maintenance',
  chef_departement: '/demandes-a-valider',
  faculte: '/',
  rectorat: '/',
}

// A dashboard is kept only where the spec requires or clearly implies one.
export const ROLE_HAS_DASHBOARD = {
  etudiant: false,
  enseignant: false,
  ats: false,
  chef_departement: false,
  faculte: true,
  rectorat: true,
}

// Derived sidebar configuration.
export const ROLE_NAVIGATION = Object.fromEntries(
  Object.entries(ROLE_ROUTE_PATHS).map(([role, paths]) => [
    role,
    paths.map((path) => ({ path, ...ROUTE_META[path] })),
  ]),
)

export function getRoleHomePath(role) {
  return ROLE_HOME[role] || '/connexion'
}

export function getAllowedPaths(role) {
  return ROLE_ROUTE_PATHS[role] || []
}

export function getRoleNavItems(role) {
  return ROLE_NAVIGATION[role] || []
}

export function isPathAllowed(role, path) {
  return getAllowedPaths(role).includes(path)
}

export function roleHasDashboard(role) {
  return Boolean(ROLE_HAS_DASHBOARD[role])
}
