import { getPriorityRank } from './priorities'
import { supabase } from './supabase'

export { supabase }

export const BRAND_CONFIG = {
  logoPath: '/logo.png',
  appName: 'Qaa',
  appNameAr: 'قاعة',
  universityName: 'Université Badji Mokhtar – Annaba',
  subtitle: 'Gestion des salles',
  tagline: 'La bonne salle, au bon moment.',
}

export const DEMO_ACCOUNTS = [
  { id: 'etudiant', label: 'Étudiant' },
  { id: 'enseignant', label: 'Enseignant' },
  { id: 'ats', label: 'ATS' },
  { id: 'chef_departement', label: 'Chef de département' },
  { id: 'faculte', label: 'Doyen Sciences' },
  { id: 'doyen_medecine', label: 'Doyen Médecine' },
  { id: 'rectorat', label: 'Rectorat' },
]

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
    description: 'Chef de département, doyen de la faculté, rectorat',
    authMode: 'email',
  },
]

// Role → page assignment lives in src/lib/roleRoutes.js (single source of
// truth for the sidebar, the router and the post-login redirect).
export {
  getRoleHomePath,
  ROLE_LABELS,
  ROLE_NAVIGATION,
} from './roleRoutes'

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

const DEMO_EMAILS = {
  etudiant: 'etudiant@demo.dz',
  enseignant: 'enseignant@demo.dz',
  ats: 'ats@demo.dz',
  chef_departement: 'chef_departement@demo.dz',
  faculte: 'doyen@demo.dz',
  doyen_medecine: 'doyen.medecine@demo.dz',
  rectorat: 'rectorat@demo.dz',
}

export function getDemoCredentials(accountId) {
  return {
    identifier: DEMO_EMAILS[accountId] || '',
    password: import.meta.env.VITE_DEMO_PASSWORD || 'Demo2026!',
  }
}

export async function fetchUserProfile(sessionUser) {
  if (!sessionUser?.id) return null

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, role, entity_id, full_name, entities(id, name, kind, parent_id)')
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

  let facultyName = ''
  const ent = profile.entities
  if (ent?.kind === 'faculte') {
    facultyName = ent.name
  } else if (ent?.parent_id) {
    const { data: parentEnt } = await supabase
      .from('entities')
      .select('name')
      .eq('id', ent.parent_id)
      .maybeSingle()
    facultyName = parentEnt?.name || ent.name || ''
  } else if (ent?.name) {
    facultyName = ent.name
  }

  return {
    id: sessionUser.id,
    email: sessionUser.email,
    role: profile.role,
    entity_id: profile.entity_id,
    full_name: profile.full_name,
    department: ent?.name || 'Université Badji Mokhtar – Annaba',
    specializations,
    faculty_name: facultyName,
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
      'Email universitaire, matricule ou mot de passe incorrect.',
    )
  }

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
  faculty = null,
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
    p_faculty: faculty ? Number(faculty) : null,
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

export async function getRoomUpcomingBookings(roomId, role = null) {
  await requireSession()

  if (role === 'etudiant') {
    const { data, error } = await supabase.rpc('get_room_busy_slots', {
      p_room_id: Number(roomId),
    })
    if (error) return []
    return (data || []).map((row) => ({
      id: row.id,
      start_at: row.start_at,
      end_at: row.end_at,
      status: row.status,
      usage: row.usage,
    }))
  }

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

export async function getRoomMaintenanceHistory(roomId) {
  if (!roomId) return { tickets: [], count: 0, total_final_cost: null }
  await requireSession()

  const { data, error } = await supabase.rpc('get_room_maintenance_history', {
    p_room_id: Number(roomId),
  })
  if (error || !data) {
    return { tickets: [], count: 0, total_final_cost: null }
  }

  return {
    tickets: Array.isArray(data.tickets) ? data.tickets : [],
    count: data.count || 0,
    total_final_cost: data.total_final_cost ?? null,
  }
}

export async function getSlotOccupyingBookings(
  roomId,
  startIso,
  endIso,
  role = null,
) {
  if (!roomId || !startIso || !endIso) return []
  await requireSession()

  if (role === 'etudiant') {
    const { data, error } = await supabase.rpc('get_room_busy_slots', {
      p_room_id: Number(roomId),
    })
    if (error) return []
    const startMs = new Date(startIso).getTime()
    const endMs = new Date(endIso).getTime()
    return (data || [])
      .filter((row) => {
        if (row.status !== 'en_attente' && row.status !== 'confirmee') {
          return false
        }
        const bStart = new Date(row.start_at).getTime()
        const bEnd = new Date(row.end_at).getTime()
        return bStart < endMs && bEnd > startMs
      })
      .map((row) => ({
        id: row.id,
        usage: row.usage,
        status: row.status,
        start_at: row.start_at,
        end_at: row.end_at,
      }))
  }

  const { data, error } = await supabase
    .from('bookings')
    .select('id, usage, status, start_at, end_at')
    .eq('room_id', Number(roomId))
    .in('status', ['en_attente', 'confirmee'])
    .lt('start_at', endIso)
    .gt('end_at', startIso)
    .order('start_at', { ascending: true })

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
      'id, room_id, start_at, end_at, purpose, usage, headcount, status, flagged, flag_reason, decision_reason, created_at, rooms(code, level, buildings(name))',
    )
    .eq('requester_id', session.user.id)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })

  if (error) {
    throw new Error(`Impossible de charger vos réservations : ${error.message}`)
  }

  return (data || []).map((b) => ({
    ...b,
    flagged: Boolean(b.flagged),
    flag_reason: b.flag_reason || '',
    room_code: b.rooms?.code || `#${b.room_id}`,
    room_label: b.rooms
      ? `${b.rooms.code}, ${b.rooms.buildings?.name || ''}, ${b.rooms.level === 0 ? 'RDC' : `Niveau ${b.rooms.level}`}`
      : `#${b.room_id}`,
  }))
}

export async function getBookingAlternatives(bookingId) {
  await requireSession()
  const { data, error } = await supabase.rpc('get_booking_alternatives', {
    p_booking_id: Number(bookingId),
  })
  if (error) {
    throw new Error(`Impossible de charger les alternatives : ${error.message}`)
  }
  return Array.isArray(data) ? data : []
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
  await requireSession()

  const { data, error } = await supabase.rpc('get_my_breakdowns')
  if (error) {
    throw new Error(`Impossible de charger vos signalements : ${error.message}`)
  }

  const hideCosts = user.role === 'etudiant' || user.role === 'enseignant'

  return (Array.isArray(data) ? data : []).map((t) => ({
    ...t,
    provider: hideCosts ? null : t.provider || null,
    quote: hideCosts ? null : t.quote ?? null,
    final_cost: hideCosts ? null : t.final_cost ?? null,
    assigned_fixer_name:
      user.role === 'etudiant' ? null : t.assigned_fixer_name || null,
    photo_paths: t.photo_paths || [],
    ticket_events: t.ticket_events || [],
  }))
}

export async function getTicketAcceptance(ticketId) {
  if (!ticketId) return null
  await requireSession()

  const { data, error } = await supabase.rpc('get_ticket_acceptance', {
    p_ticket: Number(ticketId),
  })
  if (error || !data) return null
  return data
}

export async function acceptIntervention(ticketId) {
  await requireSession()

  const { data, error } = await supabase.rpc('accept_intervention', {
    p_ticket: Number(ticketId),
  })
  if (error) {
    throw new Error(`Impossible d’enregistrer la réception : ${error.message}`)
  }
  return data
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

export async function updateTicketProgress(
  ticketId,
  { progress, status = null, note = null, finalCost = null },
) {
  await requireSession()
  const numericProgress = Number(progress)
  if (Number.isNaN(numericProgress) || numericProgress < 0 || numericProgress > 100) {
    throw new Error('La progression doit être comprise entre 0 et 100 %.')
  }
  const numericFinalCost =
    finalCost === null || finalCost === undefined || String(finalCost).trim() === ''
      ? null
      : Number(finalCost)
  if (
    numericFinalCost !== null &&
    (Number.isNaN(numericFinalCost) || numericFinalCost < 0)
  ) {
    throw new Error('Le coût final doit être un montant positif ou nul.')
  }

  const { data, error } = await supabase.rpc('update_ticket', {
    p_ticket: Number(ticketId),
    p_progress: numericProgress,
    p_note: note?.trim() || null,
    p_status: status || null,
    p_final_cost: numericFinalCost,
  })
  if (error) {
    throw new Error(
      `Impossible de mettre à jour l’avancement : ${error.message}`,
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
      supabase.from('buildings').select('id, name, entity_id, faculty_id').order('name'),
      supabase.from('entities').select('id, name, kind, parent_id').order('name'),
      supabase
        .from('rooms')
        .select('id, code, building_id, entity_id, level, type, status, buildings(name, faculty_id), entities(name)')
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
  facultyId = null,
  includeCancelled = false,
}) {
  await requireSession()

  const statuses = includeCancelled
    ? ['en_attente', 'confirmee', 'arbitrage', 'refusee', 'annulee']
    : ['en_attente', 'confirmee', 'arbitrage']

  let query = supabase
    .from('bookings')
    .select(
      'id, room_id, requester_id, start_at, end_at, purpose, usage, headcount, status, flagged, flag_reason, decision_reason, created_at, rooms!inner(id, code, building_id, entity_id, level, buildings!inner(name, faculty_id), entities(name)), profiles!bookings_requester_id_fkey(full_name)',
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
  if (facultyId) {
    query = query.eq('rooms.buildings.faculty_id', Number(facultyId))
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

export async function getArbitrages() {
  await requireSession()

  const { data, error } = await supabase.rpc('list_arbitrages')
  if (error) {
    // Fallback sur list_pending_requests si la migration 006 n'est pas encore appliquée
    const pending = await getPendingValidationRequests()
    return pending.filter((r) => r.status === 'arbitrage')
  }

  return (data || []).map((row) => ({
    id: row.booking_id,
    booking_id: row.booking_id,
    status: row.status,
    usage: row.usage,
    priority_rank: row.priority_rank,
    requester_id: row.requester_id,
    requester_name: row.requester_name,
    requester_role: row.requester_role,
    requester_entity_id: row.requester_entity_id || null,
    requester_entity_name: row.requester_entity_name || '',
    room_id: row.room_id,
    room_code: row.room_code,
    building_name: row.building_name,
    room_entity_id: row.room_entity_id || null,
    room_entity_name: row.room_entity_name || '',
    room_entity_kind: row.room_entity_kind || '',
    is_inter_department: Boolean(row.is_inter_department),
    start_at: row.start_at,
    end_at: row.end_at,
    purpose: row.purpose || '',
    headcount: row.headcount,
    equipment: row.equipment || [],
    created_at: row.created_at,
    displaced_booking: row.displaced_booking_id
      ? {
          id: row.displaced_booking_id,
          requester_name: row.displaced_owner_name || 'Demandeur',
          requester_role: row.displaced_owner_role || null,
          entity_id: row.displaced_entity_id || null,
          entity_name: row.displaced_entity_name || '',
          usage: row.displaced_usage,
          priority_rank: row.displaced_priority_rank,
          purpose: row.displaced_purpose || 'Réservation existante',
          headcount: row.displaced_headcount ?? '—',
          status: row.displaced_status || 'confirmee',
          start_at: row.displaced_start_at,
          end_at: row.displaced_end_at,
        }
      : null,
  }))
}

export async function resolveArbitration(bookingId, approve, reason = '') {
  await requireSession()

  const trimmedReason = (reason || '').trim()
  if (!trimmedReason) {
    throw new Error('Un motif est obligatoire pour trancher un arbitrage.')
  }

  const { error } = await supabase.rpc('resolve_arbitration', {
    p_id: bookingId,
    p_approve: approve,
    p_reason: trimmedReason,
  })

  if (error) {
    throw new Error(`Impossible d’enregistrer l’arbitrage : ${error.message}`)
  }

  return true
}

export async function listEntities() {
  await requireSession()

  const { data, error } = await supabase
    .from('entities')
    .select('id, name, kind, parent_id')
    .order('name')

  if (error) {
    throw new Error(`Impossible de charger les entités : ${error.message}`)
  }

  return data || []
}

export async function listAdminRooms() {
  await requireSession()

  const { data, error } = await supabase
    .from('rooms')
    .select(
      'id, code, building_id, level, type, capacity_nominal, capacity_max, equipment, entity_id, status, buildings(name), entities(name)',
    )
    .order('code')

  if (error) {
    throw new Error(`Impossible de charger les salles : ${error.message}`)
  }

  return (data || []).map((r) => ({
    id: r.id,
    code: r.code,
    building_id: r.building_id,
    building_name: r.buildings?.name || 'Campus',
    level: r.level,
    type: r.type,
    type_label: TYPE_CODE_TO_LABEL[r.type] || r.type,
    capacity_nominal: r.capacity_nominal,
    capacity_max: r.capacity_max,
    equipment: r.equipment || [],
    equipment_labels: (r.equipment || []).map((eq) => EQUIP_CODE_TO_LABEL[eq] || eq),
    entity_id: r.entity_id,
    entity_name: r.entities?.name || 'Non affectée',
    status: r.status,
  }))
}

export async function createRoom(payload) {
  await requireSession()

  const { data, error } = await supabase
    .from('rooms')
    .insert({
      code: payload.code.trim(),
      building_id: Number(payload.building_id),
      level: Number(payload.level),
      type: payload.type,
      capacity_nominal: Number(payload.capacity_nominal),
      capacity_max: Number(payload.capacity_max),
      equipment: payload.equipment || [],
      entity_id: payload.entity_id ? Number(payload.entity_id) : null,
      status: payload.status || 'disponible',
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Impossible de créer la salle : ${error.message}`)
  }

  return data
}

export async function updateRoom(roomId, payload) {
  await requireSession()

  const { data, error } = await supabase
    .from('rooms')
    .update({
      code: payload.code.trim(),
      building_id: Number(payload.building_id),
      level: Number(payload.level),
      type: payload.type,
      capacity_nominal: Number(payload.capacity_nominal),
      capacity_max: Number(payload.capacity_max),
      equipment: payload.equipment || [],
      entity_id: payload.entity_id ? Number(payload.entity_id) : null,
      status: payload.status || 'disponible',
    })
    .eq('id', Number(roomId))
    .select()
    .single()

  if (error) {
    throw new Error(`Impossible de mettre à jour la salle : ${error.message}`)
  }

  return data
}

export async function assignRoomsToEntity(roomIds, entityId, reason = '') {
  await requireSession()

  const { data, error } = await supabase.rpc('assign_rooms_entity', {
    p_room_ids: (roomIds || []).map(Number),
    p_entity_id: Number(entityId),
    p_reason: (reason || '').trim() || null,
  })

  if (error) {
    throw new Error(`Impossible d’affecter les salles : ${error.message}`)
  }

  return data
}

export async function getDoyenDashboard() {
  await requireSession()

  const { data, error } = await supabase.rpc('get_doyen_dashboard')
  if (error) {
    throw new Error(`Impossible de charger le tableau de bord du doyen : ${error.message}`)
  }

  return data
}

export async function getStudentDashboard() {
  await requireSession()
  const { data, error } = await supabase.rpc('get_student_dashboard')
  if (error) {
    throw new Error(`Impossible de charger votre tableau de bord : ${error.message}`)
  }
  return data
}

export async function getTeacherDashboard() {
  await requireSession()
  const { data, error } = await supabase.rpc('get_teacher_dashboard')
  if (error) {
    throw new Error(`Impossible de charger votre tableau de bord : ${error.message}`)
  }
  return data
}

export async function getDepartmentDashboard() {
  await requireSession()
  const { data, error } = await supabase.rpc('get_department_dashboard')
  if (error) {
    throw new Error(`Impossible de charger le tableau de bord du département : ${error.message}`)
  }
  return data
}

export async function getRectoratDashboard() {
  await requireSession()
  const { data, error } = await supabase.rpc('get_rectorat_dashboard')
  if (error) {
    throw new Error(`Impossible de charger le tableau de bord du rectorat : ${error.message}`)
  }
  return data
}

export async function listPriorityRules() {
  await requireSession()
  const { data, error } = await supabase
    .from('priority_rules')
    .select('usage, rank')
    .order('rank', { ascending: true })
  if (error) {
    throw new Error(`Impossible de charger les règles de priorité : ${error.message}`)
  }
  return data || []
}

export const ACADEMIC_YEARS = ['L1', 'L2', 'L3', 'M1', 'M2']

export const DAYS_OF_WEEK = [
  { value: 0, label: 'Dimanche' },
  { value: 1, label: 'Lundi' },
  { value: 2, label: 'Mardi' },
  { value: 3, label: 'Mercredi' },
  { value: 4, label: 'Jeudi' },
]

export async function listBuildings() {
  await requireSession()

  const { data, error } = await supabase
    .from('buildings')
    .select('id, name, faculty_id')
    .order('name')

  if (error || !data || data.length === 0) {
    return BUILDING_LIST
  }

  return data
}

export async function listDepartmentRooms(entityId) {
  await requireSession()

  let query = supabase
    .from('rooms')
    .select(
      'id, code, building_id, level, type, capacity_nominal, capacity_max, equipment, entity_id, status, buildings(name)',
    )
    .order('code')

  if (entityId) {
    query = query.eq('entity_id', Number(entityId))
  }

  const { data, error } = await query
  if (error) {
    throw new Error(`Impossible de charger les salles du département : ${error.message}`)
  }

  return (data || []).map((r) => ({
    id: r.id,
    code: r.code,
    building_id: r.building_id,
    building_name: r.buildings?.name || 'Campus',
    level: r.level,
    type: r.type,
    type_label: TYPE_CODE_TO_LABEL[r.type] || r.type,
    capacity_nominal: r.capacity_nominal,
    capacity_max: r.capacity_max,
    equipment: r.equipment || [],
    equipment_labels: (r.equipment || []).map((eq) => EQUIP_CODE_TO_LABEL[eq] || eq),
    entity_id: r.entity_id,
    status: r.status,
  }))
}

export async function listDepartmentTeachers() {
  const session = await requireSession()

  const { data, error } = await supabase.rpc('list_dept_teachers_for_chef')
  if (!error) return data || []

  // Fallback when migration 012 is not applied: scope to caller's department.
  const { data: me } = await supabase
    .from('profiles')
    .select('entity_id, role')
    .eq('id', session.user.id)
    .maybeSingle()

  let q = supabase
    .from('profiles')
    .select('id, full_name, entity_id')
    .eq('role', 'enseignant')
    .order('full_name')
  if (me?.entity_id) q = q.eq('entity_id', me.entity_id)

  const { data: rows, error: fbErr } = await q
  if (fbErr) throw new Error(`Impossible de charger les enseignants : ${fbErr.message}`)
  return rows || []
}

export async function listRoomsForAssignment({ start, end, headcount, equipment = [] }) {
  await requireSession()
  const { data, error } = await supabase.rpc('list_rooms_for_assignment', {
    p_start: start || null,
    p_end: end || null,
    p_headcount: headcount ? Number(headcount) : null,
    p_equipment: equipment || [],
  })
  if (error) {
    const msg = error.message || ''
    if (msg.includes('does not exist') || msg.includes('Could not find the function') || msg.includes('schema cache')) {
      throw new Error(
        "La migration 012_chef_affectation_cours.sql n'est pas appliquée sur Supabase. Appliquez-la dans le SQL Editor Supabase, puis rechargez la page.",
      )
    }
    throw new Error(`Impossible de charger les salles disponibles : ${msg}`)
  }
  return data || []
}

export async function chefAssignCourse({ teacherId, roomId, start, end, purpose, headcount, equipment = [] }) {
  await requireSession()
  const { data, error } = await supabase.rpc('chef_assign_course', {
    p_teacher: teacherId,
    p_room: Number(roomId),
    p_start: start,
    p_end: end,
    p_purpose: purpose,
    p_headcount: Number(headcount),
    p_equipment: equipment || [],
  })
  if (error) {
    const msg = error.message || ''
    if (msg.includes('does not exist') || msg.includes('Could not find the function') || msg.includes('schema cache')) {
      throw new Error(
        "La migration 012_chef_affectation_cours.sql n'est pas appliquée sur Supabase. Appliquez-la dans le SQL Editor Supabase, puis rechargez la page.",
      )
    }
    throw new Error(`Impossible d'affecter le cours : ${msg}`)
  }
  return data
}

export async function listDepartmentWeekBookings() {
  await requireSession()
  const now = new Date()
  const day = now.getDay()
  const diffToMon = (day + 6) % 7
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(now.getDate() - diffToMon)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 7)

  const { data, error } = await supabase
    .from('bookings')
    .select(`
      id, room_id, requester_id, start_at, end_at, purpose, usage, headcount, status, created_at,
      rooms!inner(code, entity_id, buildings(name), entities(name, kind, parent_id)),
      profiles!bookings_requester_id_fkey(full_name, entity_id)
    `)
    .eq('usage', 'cours')
    .gte('start_at', monday.toISOString())
    .lt('start_at', sunday.toISOString())
    .order('start_at', { ascending: true })

  if (error) {
    throw new Error(`Impossible de charger les cours de la semaine : ${error.message}`)
  }
  const rows = data || []
  return rows.map((b) => {
    const parts = (b.purpose || '').split('|').map((x) => (x || '').trim())
    const matiere = parts[0] || b.purpose || '-'
    const groupe = parts[1] || '-'
    return {
      id: b.id,
      teacher_name: b.profiles?.full_name || 'Enseignant',
      teacher_entity_id: b.profiles?.entity_id,
      matiere,
      groupe,
      room_code: b.rooms?.code || ('#' + b.room_id),
      room_entity_id: b.rooms?.entity_id,
      building: b.rooms?.buildings?.name || '',
      start_at: b.start_at,
      end_at: b.end_at,
      status: b.status,
    }
  })
}

export async function listDepartmentAllocations(entityId) {
  await requireSession()

  let query = supabase
    .from('department_room_allocations')
    .select(
      'id, room_id, entity_id, specialty, academic_year, subject_name, teacher_id, day_of_week, start_time, end_time, notes, created_at, rooms(code, type, capacity_nominal, capacity_max, buildings(name)), teacher:profiles!department_room_allocations_teacher_id_fkey(full_name)',
    )
    .order('academic_year')
    .order('specialty')
    .order('created_at', { ascending: false })

  if (entityId) {
    query = query.eq('entity_id', Number(entityId))
  }

  const { data, error } = await query
  if (error) {
    throw new Error(`Impossible de charger les affectations : ${error.message}`)
  }

  return (data || []).map((row) => ({
    ...row,
    room_code: row.rooms?.code || `#${row.room_id}`,
    room_type_label: TYPE_CODE_TO_LABEL[row.rooms?.type] || row.rooms?.type || '',
    building_name: row.rooms?.buildings?.name || 'Campus',
    teacher_name: row.teacher?.full_name || 'Non précisé',
  }))
}

export async function assignDepartmentRoomCourse(payload) {
  await requireSession()

  const { data, error } = await supabase.rpc('assign_department_room_course', {
    p_room_id: Number(payload.room_id),
    p_specialty: payload.specialty,
    p_academic_year: payload.academic_year,
    p_subject_name: payload.subject_name,
    p_teacher_id: payload.teacher_id || null,
    p_day_of_week:
      payload.day_of_week !== '' && payload.day_of_week !== null && payload.day_of_week !== undefined
        ? Number(payload.day_of_week)
        : null,
    p_start_time: payload.start_time || null,
    p_end_time: payload.end_time || null,
    p_notes: payload.notes || null,
  })

  if (error) {
    throw new Error(`Impossible d’enregistrer l’affectation : ${error.message}`)
  }

  return data
}

export async function removeDepartmentRoomAllocation(allocationId) {
  await requireSession()

  const { error } = await supabase.rpc('remove_department_room_allocation', {
    p_id: Number(allocationId),
  })

  if (error) {
    throw new Error(`Impossible de supprimer l’affectation : ${error.message}`)
  }

  return true
}
