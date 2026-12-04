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
    { path: '/maintenance', label: 'Pannes & Maintenance', icon: 'Wrench' },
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

function formatFrenchTimestamp(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const URGENCY_TO_DB = {
  Faible: 'faible',
  Normale: 'normale',
  Haute: 'haute',
  Critique: 'critique',
}

export function getDemoCredentials(entryGroupId, adminRole = 'chef_departement') {
  const targetRole =
    entryGroupId === 'administration' ? adminRole : entryGroupId
  if (supabase) {
    return {
      identifier: `${targetRole}@demo.dz`,
      password: 'Demo2026!',
    }
  }
  const match = MOCK_PROFILES.find((p) => p.role === targetRole)
  if (!match) return { identifier: '', password: '' }
  return {
    identifier:
      entryGroupId === 'etudiant' ? match.matricule : match.email,
    password: match.password,
  }
}

export async function getCurrentSessionProfile() {
  if (!supabase) return null
  const { data: sessionData } = await supabase.auth.getSession()
  if (!sessionData?.session) return null
  const { data, error } = await supabase.rpc('get_my_profile')
  if (error || !data) return null
  return {
    ...data,
    email: sessionData.session.user?.email || '',
  }
}

export async function signOutSession() {
  if (supabase) {
    await supabase.auth.signOut()
  }
}

export async function signInWithCredentials({ authMode, identifier, password }) {
  const cleanId = (identifier || '').trim()
  if (!cleanId || !password) {
    throw new Error('Veuillez saisir votre identifiant et votre mot de passe.')
  }

  if (supabase) {
    const email =
      authMode === 'matricule' && cleanId === '202431048215'
        ? 'etudiant@demo.dz'
        : cleanId
    const { data: authData, error: authError } =
      await supabase.auth.signInWithPassword({ email, password })
    if (authError || !authData?.user) {
      throw new Error('Identifiant ou mot de passe incorrect.')
    }
    const { data: profile, error: profError } = await supabase.rpc('get_my_profile')
    if (profError || !profile) {
      await supabase.auth.signOut()
      throw new Error('Profil utilisateur introuvable sur le serveur.')
    }
    return {
      ...profile,
      email: authData.user.email || email,
    }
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
  if (supabase) {
    const { data, error } = await supabase
      .from('notifications')
      .select('id, title, body, booking_id, ticket_id, read, created_at')
      .order('created_at', { ascending: false })
    if (error) return []
    return (data || []).map((item) => ({
      id: item.id,
      title: item.title,
      message: item.body || '',
      created_at: formatFrenchTimestamp(item.created_at),
      read: item.read,
      booking_id: item.booking_id,
      ticket_id: item.ticket_id,
    }))
  }
  return notificationsStore.filter((item) => item.roles.includes(role))
}

export async function getUnreadNotificationsCount(role) {
  if (supabase) {
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('read', false)
    if (error) return 0
    return count || 0
  }
  return notificationsStore.filter(
    (item) => item.roles.includes(role) && !item.read,
  ).length
}

export async function markNotificationRead(id) {
  if (supabase) {
    await supabase.from('notifications').update({ read: true }).eq('id', id)
    return
  }
  notificationsStore = notificationsStore.map((item) =>
    item.id === id ? { ...item, read: true } : item,
  )
  return notificationsStore
}

export async function markAllNotificationsRead(role) {
  if (supabase) {
    await supabase.from('notifications').update({ read: true }).eq('read', false)
    return
  }
  notificationsStore = notificationsStore.map((item) =>
    item.roles.includes(role) ? { ...item, read: true } : item,
  )
  return notificationsStore
}

export async function getDashboardDataForRole(role) {
  if (supabase) {
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)
    const endOfDay = new Date()
    endOfDay.setHours(23, 59, 59, 999)

    const [{ data: roomRows }, { data: bookingRows }] = await Promise.all([
      supabase
        .from('rooms')
        .select('id, code, level, type, capacity_nominal, status, buildings(name)')
        .order('code'),
      supabase
        .from('bookings')
        .select('id, start_at, end_at, purpose, usage, headcount, status, rooms(code), profiles!bookings_requester_id_fkey(full_name)')
        .gte('start_at', startOfDay.toISOString())
        .lte('start_at', endOfDay.toISOString())
        .order('start_at'),
    ])

    const rooms = (roomRows || []).map((r) => ({
      id: r.id,
      code: r.code,
      name: `${r.code}`,
      building: r.buildings?.name || 'Campus',
      floor: r.level === 0 ? 'RDC' : `Étage ${r.level}`,
      nominalCapacity: r.capacity_nominal,
      status: r.status === 'maintenance' ? 'maintenance' : 'available',
    }))

    const todayBookings = (bookingRows || []).map((b) => ({
      id: b.id,
      startTime: new Date(b.start_at).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      endTime: new Date(b.end_at).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      roomCode: b.rooms?.code || '',
      purpose: b.purpose || 'Réservation',
      requester: b.profiles?.full_name || 'Utilisateur',
      headcount: b.headcount,
      usageType: b.usage,
      status: b.status === 'confirmee' ? 'Confirmée' : 'En attente',
    }))

    let atsTickets = []
    if (role === 'ats') {
      atsTickets = await getAtsBreakdowns()
    }

    const maintenanceRooms = rooms.filter((r) => r.status === 'maintenance')
    const availableRooms = rooms.filter((r) => r.status === 'available')

    return {
      role,
      summaryCounts: {
        totalRooms: rooms.length,
        availableRooms: availableRooms.length,
        occupiedRooms: 0,
        maintenanceRooms: maintenanceRooms.length,
        todayBookingsCount: todayBookings.length,
        pendingRequestsCount: todayBookings.filter((b) => b.status === 'En attente').length,
        openTicketsCount: atsTickets.filter((t) => t.status !== 'clos' && t.status !== 'resolu').length,
      },
      todayBookings,
      pendingRequests: [],
      maintenanceRooms,
      tickets: atsTickets,
      rooms,
      sessions: TIMETABLE_SESSIONS,
    }
  }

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
  if (supabase) {
    const { data, error } = await supabase
      .from('rooms')
      .select('id, code, level, buildings(name)')
      .order('code')
    if (!error && Array.isArray(data)) {
      return data.map((room) => ({
        id: room.id,
        code: room.code,
        building: room.buildings?.name || 'Campus',
        floor: room.level === 0 ? 'RDC' : `Étage ${room.level}`,
      }))
    }
  }
  return INITIAL_ROOMS.map((room) => ({
    id: room.id,
    code: room.code,
    building: room.building,
    floor: room.floor,
  }))
}

export async function getMaintenanceCategories() {
  if (supabase) {
    const { data, error } = await supabase.rpc('list_maintenance_categories')
    if (error) {
      throw new Error(`Impossible de charger les catégories : ${error.message}`)
    }
    return data || []
  }
  return []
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
    // Private bucket: signed URLs must be loaded via getTicketPhotoSignedUrl()
    return ''
  }
  return path
}

export async function getTicketPhotoSignedUrl(ticketId, photoPath) {
  if (!photoPath) return ''
  if (mockPhotoCache.has(photoPath)) {
    return mockPhotoCache.get(photoPath)
  }
  if (!supabase) return photoPath

  const { data, error, response } = await supabase.functions.invoke('ticket-photo-url', {
    body: { ticketId: Number(ticketId), photoPath },
  })
  if (!error && data?.signedUrl) {
    return data.signedUrl
  }
  // Never bypass an explicit access/not-found rejection (401/403/404)
  if (response && [401, 403, 404].includes(response.status)) {
    return ''
  }
  // Fallback only if Edge Function is unreachable; photos_read RLS still enforces access
  const { data: signedData } = await supabase.storage
    .from('photos')
    .createSignedUrl(photoPath, 60)
  return signedData?.signedUrl || ''
}

export async function reportBreakdown(
  room,
  description,
  urgency,
  photo_paths = [],
  reporterProfile = null,
  categoryId = null,
  idempotencyKey = null,
) {
  if (supabase) {
    const { data, error } = await supabase.rpc('report_breakdown', {
      p_room: Number(room),
      p_description: description,
      p_urgency: URGENCY_TO_DB[urgency] || 'normale',
      p_photos: photo_paths,
      p_category_id: categoryId ? Number(categoryId) : null,
      p_idem: idempotencyKey || null,
    })
    if (error) {
      throw new Error(
        `Impossible d’enregistrer le signalement : ${error.message}`,
      )
    }
    const { data: roomInfo } = await supabase
      .from('rooms')
      .select('code, level, buildings(name)')
      .eq('id', Number(room))
      .maybeSingle()
    const roomLabel = roomInfo
      ? `${roomInfo.code}, ${roomInfo.buildings?.name || 'Campus'}, ${roomInfo.level === 0 ? 'RDC' : `Étage ${roomInfo.level}`}`
      : String(room)
    return {
      id: data?.ticket_id,
      ticket_id: data?.ticket_id,
      ticket_number: data?.number,
      room: Number(room),
      room_code: roomInfo?.code || String(room),
      room_label: roomLabel,
      description: description.trim(),
      urgency,
      status: 'Signalé',
      progress: 0,
      photo_paths,
      assignment: data?.assignment || null,
      assigned_fixer_name: data?.assignment?.fixer_name || null,
    }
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
    return []
  }

  return breakdownTicketsStore.filter(
    (ticket) => ticket.reporter_id === user.id,
  )
}

export async function getAtsBreakdowns({
  categoryId = null,
  status = null,
  from = null,
  to = null,
  assigned = 'all',
  location = null,
} = {}) {
  if (!supabase) return []
  const { data, error } = await supabase.rpc('list_ats_breakdowns', {
    p_category_id: categoryId ? Number(categoryId) : null,
    p_status: status || null,
    p_from: from || null,
    p_to: to || null,
    p_assigned: assigned || 'all',
    p_location: location || null,
  })
  if (error) {
    throw new Error(`Impossible de charger les pannes : ${error.message}`)
  }
  return data || []
}

export async function getAtsBreakdownDetail(ticketId) {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('get_ats_breakdown_detail', {
    p_ticket_id: Number(ticketId),
  })
  if (error || !data) return null
  return data
}
