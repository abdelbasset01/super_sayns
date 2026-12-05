import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

function parseEnvFile(path) {
  let contents
  try {
    contents = readFileSync(path, 'utf8')
  } catch (error) {
    throw new Error(`Could not read .env: ${error.message}`)
  }

  return Object.fromEntries(
    contents
      .split(/\r?\n/)
      .map((line) => line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/))
      .filter(Boolean)
      .map(([, key, rawValue]) => {
        const value = rawValue.trim()
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          return [key, value.slice(1, -1)]
        }
        return [key, value.replace(/\s+#.*$/, '')]
      }),
  )
}

function tomorrowAtFourteenInAlgiers() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Algiers',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  const tomorrow = new Date(
    Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) + 1),
  )
  const date = [
    tomorrow.getUTCFullYear(),
    String(tomorrow.getUTCMonth() + 1).padStart(2, '0'),
    String(tomorrow.getUTCDate()).padStart(2, '0'),
  ].join('-')

  return {
    start: new Date(`${date}T14:00:00+01:00`).toISOString(),
    end: new Date(`${date}T15:00:00+01:00`).toISOString(),
    label: `${date} 14:00-15:00 Africa/Algiers`,
  }
}

async function requireData(label, result) {
  if (result.error) {
    throw new Error(`${label}: ${result.error.message}`)
  }
  if (result.data == null) {
    throw new Error(`${label}: no data returned`)
  }
  return result.data
}

async function signIn(client, email, password) {
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error) {
    throw new Error(`Sign-in failed for ${email}: ${error.message}`)
  }
  return data.user
}

async function printDepartment(client, userId, roleLabel) {
  const profile = await requireData(
    `${roleLabel} profile`,
    await client.from('profiles').select('entity_id').eq('id', userId).single(),
  )
  const entity = profile.entity_id == null
    ? null
    : await requireData(
        `${roleLabel} department`,
        await client.from('entities').select('id, name').eq('id', profile.entity_id).single(),
      )
  console.log(
    `${roleLabel} department: ${entity ? `${entity.name} (entity_id=${entity.id})` : 'none'}`,
  )
  return profile
}

async function findFreeRoom(client, start, end, teacherDepartmentId) {
  const rooms = await requireData(
    'Available rooms',
    await client
      .from('rooms')
      .select('id, code, capacity_max, entity_id')
      .eq('status', 'disponible')
      .order('code'),
  )
  if (rooms.length === 0) {
    throw new Error('No rooms with status disponible were found.')
  }

  const departments = await requireData(
    'Departments',
    await client.from('entities').select('id').eq('kind', 'departement'),
  )
  const departmentIds = new Set(departments.map((department) => department.id))
  const otherDepartmentRooms = rooms.filter(
    (room) =>
      room.entity_id !== teacherDepartmentId && departmentIds.has(room.entity_id),
  )
  if (otherDepartmentRooms.length === 0) {
    throw new Error('No available room owned by another department was found.')
  }

  const bookings = await requireData(
    'Bookings overlapping the requested slot',
    await client
      .from('bookings')
      .select('room_id')
      .in('room_id', otherDepartmentRooms.map((room) => room.id))
      .in('status', ['en_attente', 'confirmee'])
      .lt('start_at', end)
      .gt('end_at', start),
  )
  const busyRoomIds = new Set(bookings.map((booking) => booking.room_id))
  const room = otherDepartmentRooms.find((candidate) => !busyRoomIds.has(candidate.id))
  if (!room) {
    throw new Error('No free room owned by another department was found for the requested slot.')
  }
  return room
}

async function createBooking(client, roomId, start, end, usage, purpose) {
  const { data, error } = await client.rpc('request_booking', {
    p_room: roomId,
    p_start: start,
    p_end: end,
    p_purpose: purpose,
    p_usage: usage,
    p_headcount: 1,
    p_equipment: [],
    p_idem: randomUUID(),
  })
  console.log(`request_booking (${usage}) result:`)
  console.log(JSON.stringify(data, null, 2))
  console.log(`request_booking (${usage}) error:`)
  console.log(JSON.stringify(error, null, 2))
  if (error) {
    throw new Error(`Could not create the booking: ${error.message}`)
  }
  if (data?.booking_id == null) {
    throw new Error(`Expected a booking id, got ${data?.status ?? 'no status'}`)
  }
  return data
}

async function getBookingStatus(client, bookingId, actionLabel) {
  const { data, error } = await client
    .from('bookings')
    .select('status')
    .eq('id', bookingId)
    .single()
  if (error) {
    console.log(`${actionLabel} status query error:`)
    console.log(JSON.stringify(error, null, 2))
    return null
  }
  return data.status
}

async function resolveArbitration(client, bookingId, reason) {
  const { data, error } = await client.rpc('resolve_arbitration', {
    p_id: bookingId,
    p_approve: true,
    p_reason: reason,
  })
  console.log('resolve_arbitration result:')
  console.log(JSON.stringify(data, null, 2))
  console.log('resolve_arbitration error:')
  console.log(JSON.stringify(error, null, 2))
  return error
}

async function main() {
  const fileEnv = parseEnvFile(new URL('../.env', import.meta.url))
  const env = { ...fileEnv, ...process.env }
  const missing = [
    ['VITE_SUPABASE_URL', env.VITE_SUPABASE_URL],
    ['VITE_SUPABASE_ANON_KEY', env.VITE_SUPABASE_ANON_KEY],
    ['DEMO_PASSWORD', env.DEMO_PASSWORD],
  ]
    .filter(([, value]) => !value)
    .map(([key]) => key)

  if (missing.length > 0) {
    throw new Error(`Missing .env value(s): ${missing.join(', ')}`)
  }

  const client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const slot = tomorrowAtFourteenInAlgiers()

  const teacher = await signIn(client, 'enseignant@demo.dz', env.DEMO_PASSWORD)
  console.log(`Signed in as teacher: ${teacher.email}`)
  const teacherProfile = await printDepartment(client, teacher.id, 'Teacher')
  const room = await findFreeRoom(client, slot.start, slot.end, teacherProfile.entity_id)
  console.log(`Selected free room: ${room.code} (room_id=${room.id})`)
  console.log(`Requested slot: ${slot.label}`)

  const reunion = await createBooking(
    client,
    room.id,
    slot.start,
    slot.end,
    'reunion',
    `Arbitration debug reunion ${randomUUID()}`,
  )
  const examen = await createBooking(
    client,
    room.id,
    slot.start,
    slot.end,
    'examen',
    `Arbitration debug examen ${randomUUID()}`,
  )
  const createdAsArbitrage =
    reunion.status === 'en_attente' && examen.status === 'arbitrage'
  console.log(`Reunion status: ${reunion.status}`)
  console.log(`Examen status: ${examen.status}`)
  console.log(`Examen returned an arbitration: ${examen.status === 'arbitrage' ? 'TRUE' : 'FALSE'}`)

  const chef = await signIn(client, 'chef_departement@demo.dz', env.DEMO_PASSWORD)
  console.log(`Signed in as chef: ${chef.email}`)
  const chefProfile = await printDepartment(client, chef.id, 'Chef')
  const { data: arbitrages, error: arbitragesError } = await client.rpc('list_arbitrages')
  console.log('list_arbitrages full response:')
  console.log(JSON.stringify(arbitrages, null, 2))
  console.log('list_arbitrages error:')
  console.log(JSON.stringify(arbitragesError, null, 2))

  const inChefList = Boolean(
    !arbitragesError &&
      Array.isArray(arbitrages) &&
      arbitrages.some((arbitrage) => String(arbitrage.booking_id) === String(examen.booking_id)),
  )
  console.log(`Teacher entity_id: ${teacherProfile.entity_id}`)
  console.log(`Chef entity_id: ${chefProfile.entity_id}`)
  console.log(`New arbitration in chef's list: ${inChefList ? 'TRUE' : 'FALSE'}`)

  const resolveError = await resolveArbitration(
    client,
    examen.booking_id,
    'Accepted by debug_validation.mjs',
  )
  const reunionStatus = await getBookingStatus(client, reunion.booking_id, 'Reunion')
  const examenStatus = await getBookingStatus(client, examen.booking_id, 'Examen')
  console.log(`Reunion booking status: ${reunionStatus ?? 'unavailable'}`)
  console.log(`Examen booking status: ${examenStatus ?? 'unavailable'}`)

  if (
    !createdAsArbitrage ||
    !inChefList ||
    resolveError ||
    reunionStatus !== 'deplacee' ||
    examenStatus !== 'confirmee'
  ) {
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(`ERROR: ${error.message}`)
  process.exitCode = 1
})
