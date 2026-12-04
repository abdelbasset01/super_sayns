export const NAV_GROUPS = [
  {
    id: 'pilotage',
    label: 'Pilotage',
    items: [
      {
        path: '/',
        label: 'Tableau de bord',
        icon: 'LayoutDashboard',
        breadcrumb: 'Pilotage / Tableau de bord',
        description: 'Synthèse opérationnelle des locaux, réservations et priorités',
      },
    ],
  },
  {
    id: 'referentiels',
    label: 'Référentiels',
    items: [
      {
        path: '/salles',
        label: 'Salles',
        icon: 'Building2',
        breadcrumb: 'Référentiels / Inventaire des salles',
        description: 'Inventaire des locaux, capacités, équipements et disponibilités',
      },
      {
        path: '/enseignants',
        label: 'Enseignants',
        icon: 'Users',
        breadcrumb: 'Référentiels / Corps enseignant',
        description: 'Annuaire académique et suivi des volumes horaires',
      },
      {
        path: '/classes',
        label: 'Classes',
        icon: 'GraduationCap',
        breadcrumb: 'Référentiels / Classes et groupes',
        description: 'Promotions, groupes de TD/TP et effectifs inscrits',
      },
    ],
  },
  {
    id: 'operations',
    label: 'Planification & Flux',
    items: [
      {
        path: '/emploi-du-temps',
        label: 'Emploi du temps',
        icon: 'CalendarDays',
        breadcrumb: 'Planification / Emploi du temps',
        description: 'Grille académique par salle, jour, semaine et mois',
      },
      {
        path: '/reservations',
        label: 'Réservations',
        icon: 'BookmarkCheck',
        breadcrumb: 'Planification / Réservations',
        description: 'Registre des réservations et arbitrage par priorité',
      },
      {
        path: '/demandes',
        label: 'Demandes',
        icon: 'FileCheck2',
        breadcrumb: 'Planification / Demandes enseignants',
        description: 'Séances supplémentaires et modifications d’horaire',
      },
      {
        path: '/maintenance',
        label: 'Maintenance',
        icon: 'Wrench',
        breadcrumb: 'Exploitation / Maintenance technique',
        description: 'Incidents techniques, interventions et indisponibilités',
      },
    ],
  },
]

export const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items)

export const WORKSPACE_CONTEXT = {
  platformName: 'UniSpace R13',
  institutionSubtitle: 'Administration des Espaces',
  academicPeriod: 'Semestre 1 • 2026–2027',
  environmentLabel: 'Données locales (hors ligne)',
  activeProfile: {
    displayName: 'Pr. Karim Mansouri',
    roleLabel: 'Chef de Département',
    department: 'Département Informatique & Systèmes',
    scope: 'Faculté des Sciences et Techniques',
    initials: 'KM',
  },
}
