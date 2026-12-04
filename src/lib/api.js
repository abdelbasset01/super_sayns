import { getPriorityRank } from './priorities'
import { supabase } from './supabase'

export { supabase }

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
    { path: '/maintenance', label: 'Pannes & Maintenance', icon: 'Wrench' },
    { path: '/signaler-panne', label: 'Signaler une panne', icon: 'AlertTriangle' },
    { path: '/notifications', label: 'Notifications', icon: 'Bell' },
  ],
  ats: [
    { path: '/', label: 'Tableau de bord', icon: 'LayoutDashboard' },
    { path: '/maintenance', label: 'Pannes & Maintenance', icon: 'Wrench' },
    { path: '/notifications', label: 'Notifications', icon: 'Bell' },
  ],
  rectorat: [
    { path: '/', label: 'Vue globale', icon: 'LayoutDashboard' },
    { path: '/salles', label: 'Salles', icon: 'Building2' },
    { path: '/calendrier', label: 'Calendrier', icon: 'CalendarDays' },
    { path: '/regles-priorite', label: 'Règles de priorité', icon: 'SlidersHorizontal' },
    { path: '/maintenance', label: 'Pannes & Maintenance', icon: 'Wrench' },
    { path: '/signaler-panne', label: 'Signaler une panne', icon: 'AlertTriangle' },
    { path: '/notifications', label: 'Notifications', icon: 'Bell' },
  ],
}

export const ROOM_TYPE_OPTIONS = [
  { value: 'amphi', label: 'Amphithéâtre' },
  { value: 'salle_td_tp', label: 'Salle TD/TP' },
  { value: 'labo', label: 'Laboratoire' },
  { value: 'salle_reunion', label: 'Salle de réunion' },
  { value: 'visio', label: 'Visioconférence' },
  { value: 'sport', label: 'Espace sportif' },
]

export const EQUIPMENT_OPTIONS_LIST = [
  { value: 'projecteur', label: 'Vidéoprojecteur' },
  { value: 'tbi', label: 'Tableau interactif' },
  { value: 'climatisation', label: 'Climatisation' },
  { value: 'acces_pmr', label: 'Accès PMR' },
  { value: 'reseau', label: 'Réseau' },
]

const TYPE_CODE_TO_LABEL = {
  amphi: 'Amphithéâtre',
  salle_td_tp: 'Salle TD/TP',
  labo: 'Laboratoire',
  salle_reunion: 'Salle de réunion',
  visio: 'Visioconférence',
  sport: 'Espace sportif',
}

const EQUIP_CODE_TO_LABEL = {
  projecteur: 'Vidéoprojecteur',
  tbi: 'Tableau interactif',
  climatisation: 'Climatisation',
  acces_pmr: 'Accès PMR',
  reseau: 'Réseau',
}

const BUILDING_LIST = [
  { id: 1, name: 'Bloc A – Pédagogique' },
  { id: 2, name: 'Bloc B – Administration & Réunions' },
  { id: 3, name: 'Bloc C – Laboratoires & Sport' },
]

let sessionExpiredHandler = null

export function setSessionExpiredHandler(handler) {
  sessionExpiredHandler = handler
}

async function requireSession() {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession()

  if (error || !session) {
    if (sessionExpiredHandler) {
      sessionExpiredHandler('Session expirée, veuillez vous reconnecter')
    }
    throw new Error('Session expirée, veuillez vous reconnecter')
  }

  return session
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

export function getDemoCredentials(entryGroupId, adminRole = 'chef_departement') {
  const targetRole =
    entryGroupId === 'administration' ? adminRole : entryGroupId
  const demoEmails = {
    etudiant: 'etudiant@demo.dz',
    enseignant: 'enseignant@demo.dz',
    ats: 'ats@demo.dz',
    chef_departement: 'chef_departement@demo.dz',
    rectorat: 'rectorat@demo.dz',
  }
  const demoPassword = import.meta.env.VITE_DEMO_PASSWORD || 'Demo2026!'
  return {
    identifier: demoEmails[targetRole] || '',
    password: demoPassword,
  }
}

export async function fetchUserProfile(sessionUser) {
  if (!sessionUser?.id) return null

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, role, entity_id, full_name, entities(name)')
    .eq('id', sessionUser.id)
    .maybeSingle()

  if (error || !profile) {
    await supabase.auth.signOut()
    throw new Error("Compte sans profil, contactez l'administrateur")
  }

  let specializations = []
  if (profile.role === 'ats') {
    const { data: specRows } = await supabase
      .from('ats_specializations')
      .select('maintenance_categories(id, code, name_fr, name_en)')
      .eq('user_id', sessionUser.id)

    specializations = (specRows || [])
      .map((row) => row.maintenance_categories)
      .filter(Boolean)

    if (specializations.length === 0) {
      try {
        specializations = await getMaintenanceCategories()
      } catch {
        specializations = []
      }
    }
  }

  return {
    id: sessionUser.id,
    email: sessionUser.email,
    role: profile.role,
    entity_id: profile.entity_id,
    full_name: profile.full_name,
    department: profile.entities?.name || 'Université Badji Mokhtar – Annaba',
    specializations,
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

export async function signInWithCredentials({ authMode, identifier, password }) {
  const cleanId = (identifier || '').trim()
  if (!cleanId || !password) {
    throw new Error('Veuillez saisir votre identifiant et votre mot de passe.')
  }

  const email =
    authMode === 'matricule' && !cleanId.includes('@')
      ? `${cleanId}@univ.local`
      : cleanId

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error || !data?.session?.user) {
    throw new Error(
      authMode === 'matricule'
        ? 'Matricule ou mot de passe incorrect.'
        : 'Adresse email universitaire ou mot de passe incorrect.',
    )
  }

  // Log temporaire demandé pour vérifier la session Supabase (à retirer plus tard)
  console.log('[Auth] Session active:', {
    id: data.session.user.id,
    email: data.session.user.email,
  })

  return fetchUserProfile(data.session.user)
}

export async function signOutSession() {
  await supabase.auth.signOut()
}

export function getSearchBuildings() {
  return BUILDING_LIST
}

export async function getNotificationsForRole() {
  const session = await requireSession()
  const { data, error } = await supabase
    .from('notifications')
    .select('id, title, body, booking_id, ticket_id, read, created_at')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Impossible de charger les notifications : ${error.message}`)
  }

  return (data || []).map((n) => ({
    id: n.id,
    title: n.title,
    message: n.body || '',
    read: n.read,
    booking_id: n.booking_id,
    ticket_id: n.ticket_id,
    created_at: formatFrenchTimestamp(n.created_at),
  }))
}

export async function getUnreadNotificationsCount() {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) return 0

  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', session.user.id)
    .eq('read', false)

  if (error) return 0
  return count || 0
}

export async function markNotificationRead(id) {
  const session = await requireSession()
  await supabase
    .from('notifications')
    .update({ read: true })
    .eq('id', id)
    .eq('user_id', session.user.id)
}

export async function markAllNotificationsRead() {
  const session = await requireSession()
  await supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', session.user.id)
    .eq('read', false)
}

export async function getDashboardDataForRole(role) {
  await requireSession()

  const [{ data: roomsData }, { data: bookingsData }] = await Promise.all([
    supabase
      .from('rooms')
      .select('id, code, level, type, capacity_nominal, capacity_max, status, buildings(name)')
      .order('code'),
    supabase
      .from('bookings')
      .select('id, room_id, start_at, end_at, purpose, usage, headcount, status, rooms(code), profiles!bookings_requester_id_fkey(full_name)')
      .in('status', ['en_attente', 'confirmee', 'arbitrage'])
      .order('start_at', { ascending: true })
      .limit(20),
  ])

  const rooms = (roomsData || []).map((r) => ({
    id: r.id,
    code: r.code,
    name: TYPE_CODE_TO_LABEL[r.type] || r.type,
    building: r.buildings?.name || 'Campus',
    floor: r.level === 0 ? 'RDC' : `Niveau ${r.level}`,
    nominalCapacity: r.capacity_nominal,
    status: r.status === 'maintenance' ? 'maintenance' : 'available',
  }))

  const todayBookings = (bookingsData || []).map((b) => ({
    id: b.id,
    roomCode: b.rooms?.code || `#${b.room_id}`,
    startTime: new Date(b.start_at).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    endTime: new Date(b.end_at).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    purpose: b.purpose || 'Occupation planifiée',
    requester: b.profiles?.full_name || 'Utilisateur',
    headcount: b.headcount,
    usageType: b.usage,
    status:
      b.status === 'confirmee'
        ? 'Confirmée'
        : b.status === 'arbitrage'
          ? 'Arbitrage'
          : 'En attente',
  }))

  let atsTickets = []
  if (role === 'ats') {
    try {
      atsTickets = await getAtsBreakdowns()
    } catch {
      atsTickets = []
    }
  }

  const maintenanceRooms = rooms.filter((r) => r.status === 'maintenance')
  const availableRooms = rooms.filter((r) => r.status === 'available')
  const pendingCount = (bookingsData || []).filter(
    (b) => b.status === 'en_attente' || b.status === 'arbitrage',
  ).length

  return {
    role,
    summaryCounts: {
      totalRooms: rooms.length,
      availableRooms: availableRooms.length,
      occupiedRooms: 0,
      maintenanceRooms: maintenanceRooms.length,
      todayBookingsCount: todayBookings.length,
      pendingRequestsCount: pendingCount,
      openTicketsCount: atsTickets.filter(
        (t) => t.status !== 'clos' && t.status !== 'resolu',
      ).length,
    },
    todayBookings,
    tickets: atsTickets,
    rooms,
  }
}

export async function roomAvailability(
  start,
  end,
  min_capacity = null,
  equipment = [],
  building = null,
  type = null,
  only_free = false,
) {
  await requireSession()

  const { data, error } = await supabase.rpc('room_availability', {
    p_start: start || null,
    p_end: end || null,
    p_min_capacity: min_capacity ? Number(min_capacity) : null,
    p_equipment: equipment || [],
    p_building: building ? Number(building) : null,
    p_type: type || null,
    p_only_free: Boolean(only_free),
  })

  if (error) {
    throw new Error(`Erreur de recherche des salles : ${error.message}`)
  }

  return (data || []).map((row) => ({
    room_id: row.room_id,
    code: row.code,
    name: row.code,
    building: row.building,
    floor: `Niveau ${row.level}`,
    type: row.type,
    type_label: TYPE_CODE_TO_LABEL[row.type] || row.type,
    capacity_nominal: row.capacity_nominal,
    capacity_max: row.capacity_max,
    equipment: row.equipment || [],
    equipment_labels: (row.equipment || []).map(
      (c) => EQUIP_CODE_TO_LABEL[c] || c,
    ),
    status: row.status,
    availability: row.availability,
  }))
}

export async function getRoomUpcomingBookings(roomId) {
  await requireSession()

  const { data, error } = await supabase
    .from('bookings')
    .select('id, start_at, end_at, purpose, usage, status')
    .eq('room_id', roomId)
    .in('status', ['en_attente', 'confirmee', 'arbitrage'])
    .gte('end_at', new Date().toISOString())
    .order('start_at', { ascending: true })
    .limit(8)

  if (error) return []
  return data || []
}

export async function requestBooking({
  room,
  start,
  end,
  purpose,
  usage = 'libre',
  headcount,
  equipment = [],
  idempotencyKey = null,
}) {
  await requireSession()

  const { data, error } = await supabase.rpc('request_booking', {
    p_room: Number(room),
    p_start: start,
    p_end: end,
    p_purpose: purpose,
    p_usage: usage,
    p_headcount: Number(headcount),
    p_equipment: equipment || [],
    p_idem: idempotencyKey,
  })

  if (error) {
    throw new Error(`Erreur lors de la réservation : ${error.message}`)
  }

  return data
}

export async function getMyBookings(user) {
  if (!user) return []
  const session = await requireSession()

  const { data, error } = await supabase
    .from('bookings')
    .select(
      'id, room_id, start_at, end_at, purpose, usage, headcount, status, decision_reason, rooms(code, level, buildings(name))',
    )
    .eq('requester_id', session.user.id)
    .order('start_at', { ascending: false })

  if (error) {
    throw new Error(`Impossible de charger vos réservations : ${error.message}`)
  }

  return (data || []).map((b) => ({
    ...b,
    room_code: b.rooms?.code || `#${b.room_id}`,
    room_label: b.rooms
      ? `${b.rooms.code}, ${b.rooms.buildings?.name || ''}, Niveau ${b.rooms.level}`
      : `#${b.room_id}`,
  }))
}

export async function cancelBooking(bookingId, reason = 'Annulée par le demandeur') {
  await requireSession()

  const { error } = await supabase.rpc('cancel_booking', {
    p_id: bookingId,
    p_reason: reason,
  })

  if (error) {
    throw new Error(`Impossible d’annuler la réservation : ${error.message}`)
  }

  return true
}

export async function getPendingValidationRequests() {
  await requireSession()

  const { data, error } = await supabase.rpc('list_pending_requests')
  if (error) {
    throw new Error(`Impossible de charger les demandes : ${error.message}`)
  }

  return (data || [])
    .map((row) => ({
      id: row.booking_id,
      booking_id: row.booking_id,
      status: row.status,
      usage: row.usage,
      priority_rank: row.priority_rank,
      requester_id: row.requester_id,
      requester_name: row.requester_name,
      requester_role: row.requester_role,
      room_id: row.room_id,
      room_code: row.room_code,
      building_name: row.building_name,
      start_at: row.start_at,
      end_at: row.end_at,
      purpose: row.purpose,
      headcount: row.headcount,
      equipment: row.equipment || [],
      created_at: row.created_at,
      displaced_booking: row.displaced_booking_id
        ? {
            id: row.displaced_booking_id,
            requester_name: row.displaced_owner_name,
            usage: row.displaced_usage,
            start_at: row.displaced_start_at,
            end_at: row.displaced_end_at,
            purpose: 'Réservation existante',
            headcount: '—',
          }
        : null,
    }))
    .sort((a, b) => {
      const rankDiff = getPriorityRank(a.usage) - getPriorityRank(b.usage)
      if (rankDiff !== 0) return rankDiff
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    })
}

export async function decideBookingRequest(bookingId, approve, reason = '', status = 'en_attente') {
  await requireSession()

  const rpcName = status === 'arbitrage' ? 'resolve_arbitration' : 'validate_booking'
  const { error } = await supabase.rpc(rpcName, {
    p_id: bookingId,
    p_approve: approve,
    p_reason: reason || null,
  })

  if (error) {
    throw new Error(`Impossible d’enregistrer la décision : ${error.message}`)
  }

  return true
}

export async function getBreakdownRooms() {
  await requireSession()

  const { data, error } = await supabase
    .from('rooms')
    .select('id, code, level, buildings(name)')
    .order('code')

  if (error) {
    throw new Error(`Impossible de charger les salles : ${error.message}`)
  }

  return (data || []).map((r) => ({
    id: r.id,
    code: r.code,
    building: r.buildings?.name || 'Campus',
    floor: r.level === 0 ? 'RDC' : `Niveau ${r.level}`,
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
  await requireSession()

  if (!photoItems || photoItems.length === 0) {
    if (onProgress) onProgress(100)
    return []
  }

  const uploadedPaths = []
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

export function resolveBreakdownPhotoUrl() {
  // Private bucket: signed URLs must be loaded via getTicketPhotoSignedUrl()
  return ''
}

export async function getTicketPhotoSignedUrl(ticketId, photoPath) {
  if (!photoPath) return ''
  await requireSession()

  const { data, error, response } = await supabase.functions.invoke('ticket-photo-url', {
    body: { ticketId: Number(ticketId), photoPath },
  })
  if (!error && data?.signedUrl) {
    return data.signedUrl
  }
  if (response && [401, 403, 404].includes(response.status)) {
    return ''
  }
  const { data: signedData } = await supabase.storage
    .from('photos')
    .createSignedUrl(photoPath, 60)
  return signedData?.signedUrl || ''
}

export async function reportBreakdown(
  room,
  description,
  photo_paths = [],
  categoryId = null,
  idempotencyKey = null,
  safetyHazard = false,
) {
  await requireSession()

  // Urgency is intentionally NOT sent: it is computed from the category
  // server-side (see migration 005). Only the safety-hazard exception is
  // forwarded for the Carpenter & Glazier category.
  const payload = {
    p_room: Number(room),
    p_description: description,
    p_photos: photo_paths || [],
    p_safety_hazard: Boolean(safetyHazard),
  }
  if (categoryId) {
    payload.p_category_id = Number(categoryId)
  }
  if (idempotencyKey) {
    payload.p_idem = idempotencyKey
  }

  const { data, error } = await supabase.rpc('report_breakdown', payload)

  if (error) {
    throw new Error(`Impossible d’enregistrer le signalement : ${error.message}`)
  }

  const { data: roomInfo } = await supabase
    .from('rooms')
    .select('code, level, buildings(name)')
    .eq('id', Number(room))
    .maybeSingle()

  const roomLabel = roomInfo
    ? `${roomInfo.code}, ${roomInfo.buildings?.name || 'Campus'}, ${roomInfo.level === 0 ? 'RDC' : `Niveau ${roomInfo.level}`}`
    : `Salle #${room}`

  const urgencyCode = data?.urgency_code || 'normale'

  return {
    id: data?.ticket_id,
    ticket_id: data?.ticket_id,
    ticket_number: data?.number,
    room: Number(room),
    room_code: roomInfo?.code || String(room),
    room_label: roomLabel,
    description: description.trim(),
    urgency: data?.urgency || 'Normale',
    urgency_code: urgencyCode,
    priority_rank: data?.priority_rank ?? null,
    due_at: data?.due_at || null,
    safety_hazard: Boolean(data?.safety_hazard),
    status: 'Signalé',
    progress: 0,
    created_at: new Date().toLocaleString('fr-FR'),
    photo_paths: photo_paths || [],
    assignment: data?.assignment || null,
    assigned_fixer_name: data?.assignment?.fixer_name || null,
    ticket_events: [
      {
        id: `ev-${Date.now()}`,
        status: 'Signalé',
        timestamp: new Date().toLocaleString('fr-FR'),
        note: 'Signalement enregistré.',
      },
    ],
  }
}

export async function getMyBreakdownReports(user) {
  if (!user) return []
  const session = await requireSession()

  const { data, error } = await supabase
    .from('tickets')
    .select(
      'id, number, room_id, category_id, assigned_fixer_id, description, urgency, priority_rank, due_at, safety_hazard, provider, quote, planned_start, planned_end, photo_paths, status, progress, created_at, rooms(code, level, buildings(name)), maintenance_categories(name_fr), fixers(full_name), ticket_events(id, status, progress, note, created_at)',
    )
    .eq('reporter_id', session.user.id)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Impossible de charger vos signalements : ${error.message}`)
  }

  const statusLabels = {
    signale: 'Signalé',
    planifie: 'Planifié',
    en_cours: 'En cours',
    resolu: 'Résolu',
    clos: 'Clôturé',
  }

  const urgencyLabels = {
    faible: 'Faible',
    normale: 'Normale',
    haute: 'Haute',
    critique: 'Critique',
  }

  return (data || []).map((t) => ({
    id: t.id,
    ticket_number: t.number,
    room: t.room_id,
    room_code: t.rooms?.code || `#${t.room_id}`,
    room_label: t.rooms
      ? `${t.rooms.code}, ${t.rooms.buildings?.name || ''}, ${t.rooms.level === 0 ? 'RDC' : `Niveau ${t.rooms.level}`}`
      : `#${t.room_id}`,
    category_id: t.category_id,
    category_name_fr: t.maintenance_categories?.name_fr || null,
    assigned_fixer_name: t.fixers?.full_name || null,
    provider: t.provider || null,
    quote: t.quote ?? null,
    planned_start: t.planned_start || null,
    planned_end: t.planned_end || null,
    description: t.description,
    urgency: urgencyLabels[t.urgency] || t.urgency,
    urgency_code: t.urgency,
    priority_rank: t.priority_rank,
    due_at: t.due_at,
    safety_hazard: Boolean(t.safety_hazard),
    status: statusLabels[t.status] || t.status,
    progress: t.progress,
    created_at: new Date(t.created_at).toLocaleString('fr-FR'),
    photo_paths: t.photo_paths || [],
    ticket_events: (t.ticket_events || []).map((ev) => ({
      id: ev.id,
      status: statusLabels[ev.status] || ev.status,
      timestamp: new Date(ev.created_at).toLocaleString('fr-FR'),
      note: ev.note,
    })),
  }))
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

export async function overrideTicketUrgency(ticketId, urgency, reason = null) {
  await requireSession()
  const { data, error } = await supabase.rpc('override_ticket_urgency', {
    p_ticket_id: Number(ticketId),
    p_urgency: urgency,
    p_reason: reason || null,
  })
  if (error) {
    throw new Error(`Impossible de modifier l’urgence : ${error.message}`)
  }
  return data
}

export async function planIntervention(
  ticketId,
  { startAt, endAt, provider, quote = null },
) {
  await requireSession()
  const cleanProvider = (provider || '').trim()
  if (!cleanProvider) {
    throw new Error('Veuillez préciser le prestataire (interne ou externe).')
  }
  if (!startAt || !endAt || new Date(endAt) <= new Date(startAt)) {
    throw new Error('La date/heure de fin doit être postérieure au début.')
  }
  const numericQuote =
    quote === null || quote === undefined || String(quote).trim() === ''
      ? null
      : Number(quote)
  if (numericQuote !== null && (Number.isNaN(numericQuote) || numericQuote < 0)) {
    throw new Error('Le devis doit être un montant positif ou nul.')
  }

  const { data, error } = await supabase.rpc('plan_intervention', {
    p_ticket: Number(ticketId),
    p_start: new Date(startAt).toISOString(),
    p_end: new Date(endAt).toISOString(),
    p_provider: cleanProvider,
    p_quote: numericQuote,
  })
  if (error) {
    throw new Error(
      `Impossible de planifier l’intervention : ${error.message}`,
    )
  }
  return data
}

export async function getAtsBreakdownDetail(ticketId) {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('get_ats_breakdown_detail', {
    p_ticket_id: Number(ticketId),
  })
  if (error || !data) return null
  return data
}


export async function listCalendarFilters() {
  const session = await requireSession()
  if (!session) {
    throw new Error('Session expirée, veuillez vous reconnecter')
  }

  const [{ data: buildings, error: bErr }, { data: entities, error: eErr }, { data: rooms, error: rErr }] =
    await Promise.all([
      supabase.from('buildings').select('id, name, entity_id').order('name'),
      supabase.from('entities').select('id, name, kind').order('name'),
      supabase
        .from('rooms')
        .select('id, code, building_id, entity_id, level, type, status, buildings(name), entities(name)')
        .order('code'),
    ])

  if (bErr) throw new Error(`Impossible de charger les bâtiments : ${bErr.message}`)
  if (eErr) throw new Error(`Impossible de charger les entités : ${eErr.message}`)
  if (rErr) throw new Error(`Impossible de charger les salles : ${rErr.message}`)

  return {
    buildings: buildings || [],
    entities: entities || [],
    rooms: (rooms || []).map((r) => ({
      id: r.id,
      code: r.code,
      building_id: r.building_id,
      building_name: r.buildings?.name || '',
      entity_id: r.entity_id,
      entity_name: r.entities?.name || '',
      level: r.level,
      type: r.type,
      status: r.status,
    })),
  }
}

export async function getCalendarBookings({
  from,
  to,
  roomIds = null,
  buildingId = null,
  entityId = null,
  includeCancelled = false,
}) {
  await requireSession()

  const statuses = includeCancelled
    ? ['en_attente', 'confirmee', 'arbitrage', 'refusee', 'annulee']
    : ['en_attente', 'confirmee', 'arbitrage']

  let query = supabase
    .from('bookings')
    .select(
      'id, room_id, requester_id, start_at, end_at, purpose, usage, headcount, status, flagged, flag_reason, decision_reason, created_at, rooms!inner(id, code, building_id, entity_id, level, buildings(name), entities(name)), profiles!bookings_requester_id_fkey(full_name)',
    )
    .in('status', statuses)
    .lt('start_at', to)
    .gt('end_at', from)
    .order('start_at', { ascending: true })

  if (Array.isArray(roomIds) && roomIds.length > 0) {
    query = query.in('room_id', roomIds.map(Number))
  }
  if (buildingId) {
    query = query.eq('rooms.building_id', Number(buildingId))
  }
  if (entityId) {
    query = query.eq('rooms.entity_id', Number(entityId))
  }

  const { data, error } = await query
  if (error) {
    throw new Error(`Impossible de charger le calendrier : ${error.message}`)
  }

  return (data || []).map((row) => ({
    id: row.id,
    room_id: row.room_id,
    room_code: row.rooms?.code || `#${row.room_id}`,
    building_id: row.rooms?.building_id || null,
    building_name: row.rooms?.buildings?.name || 'Campus',
    entity_id: row.rooms?.entity_id || null,
    entity_name: row.rooms?.entities?.name || '',
    floor: row.rooms?.level === 0 ? 'RDC' : `Niveau ${row.rooms?.level ?? ''}`,
    requester_id: row.requester_id,
    requester_name: row.profiles?.full_name || 'Utilisateur',
    start_at: row.start_at,
    end_at: row.end_at,
    purpose: row.purpose || '',
    usage: row.usage,
    headcount: row.headcount,
    status: row.status,
    flagged: Boolean(row.flagged),
    flag_reason: row.flag_reason || '',
    decision_reason: row.decision_reason || '',
    created_at: row.created_at,
  }))
}
