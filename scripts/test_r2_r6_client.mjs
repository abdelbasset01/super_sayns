/**
 * Client de test R2 (Emploi du temps) & R6 (Événements scientifiques)
 * Démontre les endpoints AP-01 (disponibilité) et AP-02 (réservation idempotente)
 * documentés dans docs/openapi.yaml.
 *
 * Exécution : npm run test:api
 */
import fs from 'node:fs'
import path from 'node:path'

function loadEnv() {
  const envPath = path.resolve(process.cwd(), '.env')
  if (!fs.existsSync(envPath)) {
    throw new Error('Fichier .env introuvable à la racine du projet.')
  }
  const env = {}
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return env
}

const env = loadEnv()
const BASE_URL = env.VITE_SUPABASE_URL
const API_KEY = env.VITE_SUPABASE_ANON_KEY
const DEMO_PASSWORD = env.VITE_DEMO_PASSWORD || 'Demo2026!'

if (!BASE_URL || !API_KEY) {
  throw new Error('VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY sont requis dans .env')
}

async function apiRequest(endpoint, { method = 'POST', token = null, body = null } = {}) {
  const headers = {
    apikey: API_KEY,
    'Content-Type': 'application/json',
  }
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} (${endpoint}): ${data?.message || data?.error_description || text}`)
  }
  return data
}

async function main() {
  console.log('=== 1. Authentification du client R2 / R6 ===')
  const auth = await apiRequest('/auth/v1/token?grant_type=password', {
    body: { email: 'chef_departement@demo.dz', password: DEMO_PASSWORD },
  })
  const token = auth.access_token
  console.log('Connecté en tant que chef_departement@demo.dz\n')

  // Créneau de test : dans 5 jours, 10:00 -> 11:30 (+01:00)
  const targetDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10)
  const slotStart = `${targetDate}T10:00:00+01:00`
  const slotEnd = `${targetDate}T11:30:00+01:00`

  console.log(`=== 2. AP-01 (R2) — Recherche de disponibilité (${slotStart} -> ${slotEnd}) ===`)
  const t0 = performance.now()
  const rooms = await apiRequest('/rest/v1/rpc/room_availability', {
    token,
    body: {
      p_start: slotStart,
      p_end: slotEnd,
      p_min_capacity: 30,
      p_equipment: ['projecteur'],
      p_only_free: false,
    },
  })
  const elapsedMs = Math.round(performance.now() - t0)
  console.log(`Trouvé ${rooms.length} salle(s) compatible(s) en ${elapsedMs} ms :`)
  console.table(
    rooms.slice(0, 6).map((r) => ({
      id: r.room_id,
      code: r.code,
      batiment: r.building,
      type: r.type,
      cap_max: r.capacity_max,
      disponibilite: r.availability,
    })),
  )

  const freeRoom = rooms.find((r) => r.availability === 'libre')
  if (!freeRoom) {
    console.log('\nAucune salle libre sur ce créneau pour le test AP-02.')
    return
  }

  console.log(`\n=== 3. AP-02 (R2) — Réservation idempotente via API sur ${freeRoom.code} ===`)
  const idemKey = `r2-demo-${targetDate}-${freeRoom.room_id}`
  const bookingRes = await apiRequest('/rest/v1/rpc/request_booking', {
    token,
    body: {
      p_room: freeRoom.room_id,
      p_start: slotStart,
      p_end: slotEnd,
      p_purpose: '[API R2] Cours Algorithmique (Test Client)',
      p_usage: 'cours',
      p_headcount: Math.min(30, freeRoom.capacity_max),
      p_equipment: ['projecteur'],
      p_idem: idemKey,
      p_source: 'r2',
    },
  })
  console.log('Réponse AP-02 :', bookingRes)

  console.log('\n=== 4. Vérification Idempotence (re-envoi même clé p_idem) ===')
  const retryRes = await apiRequest('/rest/v1/rpc/request_booking', {
    token,
    body: {
      p_room: freeRoom.room_id,
      p_start: slotStart,
      p_end: slotEnd,
      p_purpose: '[API R2] Cours Algorithmique (Test Client)',
      p_usage: 'cours',
      p_headcount: Math.min(30, freeRoom.capacity_max),
      p_equipment: ['projecteur'],
      p_idem: idemKey,
      p_source: 'r2',
    },
  })
  console.log('Réponse re-envoi idempotent :', retryRes)
}

main().catch((err) => {
  console.error('Échec du client API :', err.message)
  process.exit(1)
})
