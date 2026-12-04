export const INITIAL_NOTIFICATIONS = [
  {
    id: 'notif-1',
    title: 'Nouvelle demande de séance supplémentaire',
    detail: 'Dr. Salma Benali sollicite la salle A-202 pour L3-INFO-G1.',
    time: 'Il y a 2 h',
    unread: true,
    targetPath: '/demandes',
  },
  {
    id: 'notif-2',
    title: 'Salle A-204 placée en maintenance',
    detail: 'Ticket MNT-2026-041 : 2 créneaux impactés à réaffecter.',
    time: 'Il y a 3 h',
    unread: true,
    targetPath: '/maintenance',
  },
  {
    id: 'notif-3',
    title: 'Réservation R6 confirmée',
    detail: 'Grand Auditoire C1 réservé demain (09:00 - 12:00) pour le colloque.',
    time: 'Hier',
    unread: false,
    targetPath: '/reservations',
  },
]

export const RECENT_ACTIVITY = [
  {
    id: 'act-1',
    category: 'demande',
    title: 'Demande DEM-2026-014 soumise par Dr. Salma Benali',
    description: 'Séance supplémentaire Rattrapage Génie Logiciel (Jeudi 14:00)',
    timestamp: 'Aujourd’hui • 10:15',
    tone: 'warning',
  },
  {
    id: 'act-2',
    category: 'maintenance',
    title: 'Incident MNT-2026-041 qualifié sur A-204',
    description: 'ClimTech Campus planifié demain à 08:30 — salle bloquée',
    timestamp: 'Aujourd’hui • 09:30',
    tone: 'danger',
  },
  {
    id: 'act-3',
    category: 'reservation',
    title: 'Réservation RES-2026-103 confirmée (Source R2)',
    description: 'LAB-B201 attribué à Dr. Youssef Haddad pour M2-RSD-G1',
    timestamp: 'Aujourd’hui • 08:45',
    tone: 'success',
  },
  {
    id: 'act-4',
    category: 'demande',
    title: 'Demande DEM-2026-012 approuvée',
    description: 'Salle A-301 confirmée pour Pr. Nadia Chraibi (L2-MATH-G1)',
    timestamp: 'Hier • 16:20',
    tone: 'success',
  },
  {
    id: 'act-5',
    category: 'maintenance',
    title: 'Intervention démarrée sur LAB-B203',
    description: 'ÉlecPro Maintenance sur site — 3 séances redirigées',
    timestamp: 'Hier • 15:05',
    tone: 'accent',
  },
]
