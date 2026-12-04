import { createClient } from '@supabase/supabase-js'
import { INITIAL_TICKETS } from '../data/mockMaintenance'
import { INITIAL_REQUESTS } from '../data/mockRequests'
import { INITIAL_ROOMS } from '../data/mockRooms'
import { INITIAL_BOOKINGS, TIMETABLE_SESSIONS } from '../data/mockSchedule'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null

export const BRAND_CONFIG = {
  logoPath: '/logo.svg',
  universityName: 'Université Badji Mokhtar – Annaba',
  subtitle: 'Gestion des salles',
}

export const ROLE_LABELS = {
  etudiant: 'Étudiant',
  enseignant: 'Enseignant',
  ats: 'Personnel ATS',
  chef_departement: 'Chef de département',
  rectorat: 'Rectorat',
}

export const ENTRY_GROUPS = [
  {
    id: 'etudiant',
    label: 'Étudiant',
    description: 'Connexion par matricule étudiant',
    authMode: 'matricule',
  },
  {
    id: 'enseignant',
    label: 'Enseignant',
    description: 'Connexion par email universitaire',
    authMode: 'email',
  },
  {
    id: 'ats',
    label: 'Personnel ATS',
    description: 'Gestion des locaux et maintenance',
    authMode: 'email',
  },
  {
    id: 'administration',
    label: 'Administration',
    description: 'Chef de département, rectorat',
    authMode: 'email',
  },
]

const MOCK_PROFILES = [
  {
    id: 'prof-etu-1',
    role: 'etudiant',
    full_name: 'Rami Zitouni',
    matricule: '202431048215',
    email: 'r.zitouni@etu.univ-annaba.dz',
    password: 'demo-etudiant',
    department: 'Informatique',
    faculty: 'Faculté des Sciences',
  },
  {
    id: 'prof-ens-1',
    role: 'enseignant',
    full_name: 'Dr. Salma Benali',
    matricule: null,
    email: 's.benali@univ-annaba.dz',
    password: 'demo-enseignant',
    department: 'Informatique',
    faculty: 'Faculté des Sciences',
  },
  {
    id: 'prof-chef-1',
    role: 'chef_departement',
    full_name: 'Pr. Karim Mansouri',
    matricule: null,
    email: 'k.mansouri@univ-annaba.dz',
    password: 'demo-chef',
    department: 'Informatique',
    faculty: 'Faculté des Sciences',
  },
  {
    id: 'prof-ats-1',
    role: 'ats',
    full_name: 'Nabil Ouali',
    matricule: null,
    email: 'n.ouali@univ-annaba.dz',
    password: 'demo-ats',
    department: 'Service ATS — Infrastructure',
    faculty: 'Services Centraux',
  },
  {
    id: 'prof-rect-1',
    role: 'rectorat',
    full_name: 'Pr. Mourad Benaissa',
    matricule: null,
    email: 'rectorat.espaces@univ-annaba.dz',
    password: 'demo-rectorat',
    department: 'Vice-Rectorat Pédagogie',
    faculty: 'Rectorat',
  },
]

export const ROLE_NAVIGATION = {
  etudiant: [
    { path: '/', label: 'Tableau de bord', icon: 'LayoutDashboard' },
    { path: '/rechercher-salle', label: 'Rechercher une salle', icon: 'Search' },
    { path: '/mes-reservations', label: 'Mes réservations', icon: 'BookmarkCheck' },
    { path: '/signaler-panne', label: 'Signaler une panne', icon: 'AlertTriangle' },
    { path: '/notifications', label: 'Notifications', icon: 'Bell' },
  ],
  enseignant: [
    { path: '/', label: 'Tableau de bord', icon: 'LayoutDashboard' },
    { path: '/rechercher-salle', label: 'Rechercher une salle', icon: 'Search' },
    { path: '/calendrier', label: 'Calendrier', icon: 'CalendarDays' },
    { path: '/mes-reservations', label: 'Mes réservations', icon: 'BookmarkCheck' },
    { path: '/signaler-panne', label: 'Signaler une panne', icon: 'AlertTriangle' },
    { path: '/notifications', label: 'Notifications', icon: 'Bell' },
  ],
  chef_departement: [
    { path: '/', label: 'Tableau de bord', icon: 'LayoutDashboard' },
    { path: '/affectation-cours', label: 'Affectation des cours', icon: 'BookOpenCheck' },
    { path: '/salles-departement', label: 'Salles du département', icon: 'Building2' },
    { path: '/demandes-a-valider', label: 'Demandes à valider', icon: 'FileCheck2' },
    { path: '/arbitrages', label: 'Arbitrages', icon: 'Scale' },
    { path: '/calendrier', label: 'Calendrier', icon: 'CalendarDays' },
    { path: '/signaler-panne', label: 'Signaler une panne', icon: 'AlertTriangle' },
    { path: '/notifications', label: 'Notifications', icon: 'Bell' },
  ],
  ats: [
    { path: '/', label: 'Tableau de bord', icon: 'LayoutDashboard' },
    { path: '/salles', label: 'Salles', icon: 'Building2' },
    { path: '/demandes-a-valider', label: 'Demandes à valider', icon: 'FileCheck2' },
    { path: '/arbitrages', label: 'Arbitrages', icon: 'Scale' },
    { path: '/maintenance', label: 'Maintenance', icon: 'Wrench' },
    { path: '/calendrier', label: 'Calendrier', icon: 'CalendarDays' },
    { path: '/signaler-panne', label: 'Signaler une panne', icon: 'AlertTriangle' },
    { path: '/notifications', label: 'Notifications', icon: 'Bell' },
  ],
  rectorat: [
    { path: '/', label: 'Vue globale', icon: 'LayoutDashboard' },
    { path: '/salles', label: 'Salles', icon: 'Building2' },
    { path: '/calendrier', label: 'Calendrier', icon: 'CalendarDays' },
    { path: '/regles-priorite', label: 'Règles de priorité', icon: 'SlidersHorizontal' },
    { path: '/signaler-panne', label: 'Signaler une panne', icon: 'AlertTriangle' },
    { path: '/notifications', label: 'Notifications', icon: 'Bell' },
  ],
}

let notificationsStore = [
  {
    id: 'notif-101',
    roles: ['chef_departement', 'ats'],
    title: 'Demande de séance supplémentaire en attente',
    message: 'Dr. Salma Benali demande la salle A-202 pour L3-INFO-G1 (Jeudi 14:00–15:30).',
    created_at: 'Aujourd’hui, 10:15',
    read: false,
    link: '/demandes-a-valider',
  },
  {
    id: 'notif-102',
    roles: ['chef_departement', 'ats', 'rectorat'],
    title: 'Salle A-204 placée en maintenance',
    message: 'Ticket T-0012 : panne climatisation, 2 séances à réaffecter.',
    created_at: 'Aujourd’hui, 09:20',
    read: false,
    link: '/maintenance',
  },
  {
    id: 'notif-103',
    roles: ['enseignant', 'etudiant'],
    title: 'Mise à jour de salle — TD Génie Logiciel',
    message: 'Votre séance de 10:45 est confirmée en salle A-201.',
    created_at: 'Aujourd’hui, 08:30',
    read: false,
    link: '/mes-reservations',
  },
  {
    id: 'notif-104',
    roles: ['etudiant', 'enseignant', 'chef_departement', 'ats', 'rectorat'],
    title: 'Maintenance programmée — LAB-B203',
    message: 'Intervention électrique en cours sur le laboratoire LAB-B203.',
    created_at: 'Hier, 16:40',
    read: true,
    link: '/',
  },
]

const mockPhotoCache = new Map()
let nextTicketSeq = 13

let breakdownTicketsStore = [
  {
    id: 'brk-12',
    ticket_number: 'T-0012',
    room: 'rm-a204',
    room_code: 'A-204',
    room_label: 'A-204, Bâtiment A — Sciences, 2e étage',
    description:
      'Panne complète du bloc de climatisation mural durant le TD de 10h, disjonction répétée au tableau.',
    urgency: 'Haute',
    status: 'Planifié',
    progress: 50,
    reporter_id: 'prof-etu-1',
    created_at: '04/12/2026 à 09:15',
    photo_paths: [],
    ticket_events: [
      {
        id: 'ev-12-1',
        status: 'Signalé',
        timestamp: '04/12/2026, 09:15',
        note: 'Signalement déposé par Rami Zitouni (Étudiant).',
      },
      {
        id: 'ev-12-2',
        status: 'Planifié',
        timestamp: '04/12/2026, 10:05',
        note: 'Intervention ClimTech Campus programmée demain à 08:30.',
      },
    ],
  },
  {
    id: 'brk-11',
    ticket_number: 'T-0011',
    room: 'rm-b101',
    room_code: 'B-101',
    room_label: 'B-101, Bâtiment B — Ingénierie, 1er étage',
    description:
      'Prise électrique murale côté tableau arrachée, risque de faux contact lors du branchement des rallonges.',
    urgency: 'Normale',
    status: 'Résolu',
    progress: 100,
    reporter_id: 'prof-etu-1',
    created_at: '29/11/2026 à 14:20',
    photo_paths: [],
    ticket_events: [
      {
        id: 'ev-11-1',
        status: 'Signalé',
        timestamp: '29/11/2026, 14:20',
        note: 'Signalement enregistré.',
      },
      {
        id: 'ev-11-2',
        status: 'Planifié',
        timestamp: '29/11/2026, 16:00',
        note: 'Vérification affectée à l’équipe électrique ATS.',
      },
      {
        id: 'ev-11-3',
        status: 'En cours',
        timestamp: '30/11/2026, 08:45',
        note: 'Remplacement du boîtier mural en cours.',
      },
      {
        id: 'ev-11-4',
        status: 'Résolu',
        timestamp: '30/11/2026, 10:15',
        note: 'Prise remplacée et testée conforme.',
      },
    ],
  },
  {
    id: 'brk-10',
    ticket_number: 'T-0010',
    room: 'rm-a101',
    room_code: 'AMPHI-A1',
    room_label: 'AMPHI-A1, Bâtiment A — Sciences, RDC',
    description:
      'Micro sans fil n°2 sans signal audio malgré le changement de piles.',
    urgency: 'Normale',
    status: 'En cours',
    progress: 70,
    reporter_id: 'prof-ens-1',
    created_at: '02/12/2026 à 11:10',
    photo_paths: [],
    ticket_events: [
      {
        id: 'ev-10-1',
        status: 'Signalé',
        timestamp: '02/12/2026, 11:10',
        note: 'Signalement déposé par Dr. Salma Benali.',
      },
      {
        id: 'ev-10-2',
        status: 'Planifié',
        timestamp: '02/12/2026, 14:30',
        note: 'Contrôle audiovisuel planifié.',
      },
      {
        id: 'ev-10-3',
        status: 'En cours',
        timestamp: '03/12/2026, 09:00',
        note: 'Test du récepteur HF et remplacement de l’émetteur.',
      },
    ],
  },
  {
    id: 'brk-09',
    ticket_number: 'T-0009',
    room: 'rm-b203',
    room_code: 'LAB-B203',
    room_label: 'LAB-B203, Bâtiment B — Ingénierie, 2e étage',
    description:
      'Coupure de la ligne de paillasses côté fenêtre lors de la mise sous tension des oscilloscopes.',
    urgency: 'Critique',
    status: 'En cours',
    progress: 75,
    reporter_id: 'prof-chef-1',
    created_at: '03/12/2026 à 14:40',
    photo_paths: [],
    ticket_events: [
      {
        id: 'ev-09-1',
        status: 'Signalé',
        timestamp: '03/12/2026, 14:40',
        note: 'Signalement prioritaire enregistré.',
      },
      {
        id: 'ev-09-2',
        status: 'Planifié',
        timestamp: '03/12/2026, 15:05',
        note: 'Salle bloquée et prestataire ÉlecPro mandaté.',
      },
      {
        id: 'ev-09-3',
        status: 'En cours',
        timestamp: '04/12/2026, 08:30',
        note: 'Remplacement du disjoncteur différentiel en cours.',
      },
    ],
  },
  {
    id: 'brk-08',
    ticket_number: 'T-0008',
    room: 'rm-c102',
    room_code: 'VISIO-C102',
    room_label: 'VISIO-C102, Bâtiment C — Conférences & Labos, 1er étage',
    description:
      'Léger décalage du préréglage de cadrage de la caméra grand-angle lors des visioconférences.',
    urgency: 'Faible',
    status: 'Signalé',
    progress: 15,
    reporter_id: 'prof-ats-1',
    created_at: '03/12/2026 à 16:00',
    photo_paths: [],
    ticket_events: [
      {
        id: 'ev-08-1',
        status: 'Signalé',
        timestamp: '03/12/2026, 16:00',
        note: 'Signalement enregistré par le service ATS.',
      },
    ],
  },
]

function sanitizeProfile(profile) {
  return {
    id: profile.id,
    role: profile.role,
    full_name: profile.full_name,
    matricule: profile.matricule,
    email: profile.email,
    department: profile.department,
    faculty: profile.faculty,
  }
}

function formatFrenchNow() {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, '0')
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const yyyy = now.getFullYear()
  const hh = String(now.getHours()).padStart(2, '0')
  const min = String(now.getMinutes()).padStart(2, '0')
  return `${dd}/${mm}/${yyyy} à ${hh}:${min}`
}

export function getDemoCredentials(entryGroupId, adminRole = 'chef_departement') {
  const targetRole =
    entryGroupId === 'administration' ? adminRole : entryGroupId
  const match = MOCK_PROFILES.find((p) => p.role === targetRole)
  if (!match) return { identifier: '', password: '' }
  return {
    identifier:
      entryGroupId === 'etudiant' ? match.matricule : match.email,
    password: match.password,
  }
}

export async function signInWithCredentials({ authMode, identifier, password }) {
  const cleanId = (identifier || '').trim()
  if (!cleanId || !password) {
    throw new Error('Veuillez saisir votre identifiant et votre mot de passe.')
  }

  const profile = MOCK_PROFILES.find((p) => {
    if (authMode === 'matricule') {
      return p.matricule === cleanId && p.password === password
    }
    return (
      p.email.toLowerCase() === cleanId.toLowerCase() &&
      p.password === password
    )
  })

  if (!profile) {
    throw new Error(
      authMode === 'matricule'
        ? 'Matricule ou mot de passe incorrect.'
        : 'Adresse email universitaire ou mot de passe incorrect.',
    )
  }

  // Le rôle provient exclusivement du compte (profiles), jamais du formulaire choisi.
  return sanitizeProfile(profile)
}

export async function getProfileById(id) {
  const match = MOCK_PROFILES.find((p) => p.id === id)
  return match ? sanitizeProfile(match) : null
}

export async function getNotificationsForRole(role) {
  return notificationsStore.filter((item) => item.roles.includes(role))
}

export async function getUnreadNotificationsCount(role) {
  return notificationsStore.filter(
    (item) => item.roles.includes(role) && !item.read,
  ).length
}

export async function markNotificationRead(id) {
  notificationsStore = notificationsStore.map((item) =>
    item.id === id ? { ...item, read: true } : item,
  )
  return notificationsStore
}

export async function markAllNotificationsRead(role) {
  notificationsStore = notificationsStore.map((item) =>
    item.roles.includes(role) ? { ...item, read: true } : item,
  )
  return notificationsStore
}

export async function getDashboardDataForRole(role) {
  const todayBookings = INITIAL_BOOKINGS.filter(
    (b) => b.date === 'Aujourd’hui',
  )
  const pendingRequests = INITIAL_REQUESTS.filter(
    (r) => r.status === 'pending',
  )
  const maintenanceRooms = INITIAL_ROOMS.filter(
    (r) => r.status === 'maintenance',
  )
  const availableRooms = INITIAL_ROOMS.filter(
    (r) => r.status === 'available',
  )

  return {
    role,
    summaryCounts: {
      totalRooms: INITIAL_ROOMS.length,
      availableRooms: availableRooms.length,
      occupiedRooms: INITIAL_ROOMS.filter((r) => r.status === 'occupied').length,
      maintenanceRooms: maintenanceRooms.length,
      todayBookingsCount: todayBookings.length,
      pendingRequestsCount: pendingRequests.length,
      openTicketsCount: INITIAL_TICKETS.filter((t) => t.status !== 'Clôturé')
        .length,
    },
    todayBookings,
    pendingRequests,
    maintenanceRooms,
    tickets: INITIAL_TICKETS,
    rooms: INITIAL_ROOMS,
    sessions: TIMETABLE_SESSIONS,
  }
}

export async function getBreakdownRooms() {
  return INITIAL_ROOMS.map((room) => ({
    id: room.id,
    code: room.code,
    building: room.building,
    floor: room.floor,
  }))
}

export async function uploadBreakdownPhotos(photoItems, onProgress) {
  if (!photoItems || photoItems.length === 0) {
    if (onProgress) onProgress(100)
    return []
  }

  const uploadedPaths = []

  if (supabase) {
    for (let i = 0; i < photoItems.length; i += 1) {
      const item = photoItems[i]
      const safeName = item.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const storagePath = `breakdowns/${Date.now()}-${i}-${safeName}`
      const { error } = await supabase.storage
        .from('photos')
        .upload(storagePath, item.file, {
          contentType: item.file.type || 'image/jpeg',
          upsert: false,
        })
      if (error) {
        throw new Error(
          `Échec du téléversement de « ${item.name} » : ${error.message}`,
        )
      }
      uploadedPaths.push(storagePath)
      if (onProgress) {
        onProgress(Math.round(((i + 1) / photoItems.length) * 100))
      }
    }
    return uploadedPaths
  }

  for (let i = 0; i < photoItems.length; i += 1) {
    const item = photoItems[i]
    await new Promise((resolve) => setTimeout(resolve, 140))
    const mockPath = `photos/mock/${Date.now()}-${i}-${item.name}`
    mockPhotoCache.set(mockPath, item.previewUrl)
    uploadedPaths.push(mockPath)
    if (onProgress) {
      onProgress(Math.round(((i + 1) / photoItems.length) * 100))
    }
  }

  return uploadedPaths
}

export function resolveBreakdownPhotoUrl(path) {
  if (!path) return ''
  if (mockPhotoCache.has(path)) {
    return mockPhotoCache.get(path)
  }
  if (supabase) {
    const { data } = supabase.storage.from('photos').getPublicUrl(path)
    return data?.publicUrl || ''
  }
  return path
}

export async function reportBreakdown(
  room,
  description,
  urgency,
  photo_paths = [],
  reporterProfile = null,
) {
  if (supabase) {
    const { data, error } = await supabase.rpc('report_breakdown', {
      room,
      description,
      urgency,
      photo_paths,
    })
    if (error) {
      throw new Error(
        `Impossible d’enregistrer le signalement : ${error.message}`,
      )
    }
    return data
  }

  const matchedRoom =
    INITIAL_ROOMS.find((r) => r.id === room || r.code === room) || null
  const seq = String(nextTicketSeq).padStart(4, '0')
  nextTicketSeq += 1
  const createdAt = formatFrenchNow()
  const roomLabel = matchedRoom
    ? `${matchedRoom.code}, ${matchedRoom.building}, ${matchedRoom.floor}`
    : room

  const newTicket = {
    id: `brk-${Date.now()}`,
    ticket_number: `T-${seq}`,
    room,
    room_code: matchedRoom ? matchedRoom.code : room,
    room_label: roomLabel,
    description: description.trim(),
    urgency,
    status: 'Signalé',
    progress: 15,
    reporter_id: reporterProfile?.id || 'anonymous',
    created_at: createdAt,
    photo_paths,
    ticket_events: [
      {
        id: `ev-${Date.now()}`,
        status: 'Signalé',
        timestamp: createdAt.replace(' à ', ', '),
        note: reporterProfile?.full_name
          ? `Signalement déposé par ${reporterProfile.full_name}.`
          : 'Signalement enregistré.',
      },
    ],
  }

  breakdownTicketsStore = [newTicket, ...breakdownTicketsStore]
  return newTicket
}

export async function getMyBreakdownReports(user) {
  if (!user) return []

  if (supabase) {
    const { data, error } = await supabase.rpc('get_my_breakdowns')
    if (!error && Array.isArray(data)) {
      return data
    }
  }

  return breakdownTicketsStore.filter(
    (ticket) => ticket.reporter_id === user.id,
  )
}
