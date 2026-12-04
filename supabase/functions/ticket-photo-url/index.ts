import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Server configuration error' }, 500)
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Authentication required' }, 401)
  }

  let payload: { ticketId?: number; photoPath?: string }
  try {
    payload = await req.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400)
  }

  const photoPath = typeof payload.photoPath === 'string' ? payload.photoPath.trim() : ''
  const ticketId = Number(payload.ticketId)
  if (!photoPath || photoPath.includes('..') || !Number.isInteger(ticketId) || ticketId <= 0) {
    return jsonResponse({ error: 'Not found' }, 404)
  }

  // Verify caller JWT (role and identity come strictly from the verified token)
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: authData, error: authError } = await userClient.auth.getUser()
  if (authError || !authData?.user) {
    return jsonResponse({ error: 'Invalid session' }, 401)
  }

  // Enforce scoped ticket/photo access on the server; return 404 when out of scope
  const { data: ticketRow, error: ticketErr } = await userClient
    .from('tickets')
    .select('id, photo_paths')
    .eq('id', ticketId)
    .maybeSingle()

  if (ticketErr || !ticketRow || !Array.isArray(ticketRow.photo_paths) || !ticketRow.photo_paths.includes(photoPath)) {
    return jsonResponse({ error: 'Not found' }, 404)
  }

  const { data: allowed, error: accessErr } = await userClient.rpc('can_access_ticket_photo', {
    p_object_path: photoPath,
  })
  if (accessErr || allowed !== true) {
    return jsonResponse({ error: 'Not found' }, 404)
  }

  // Mint short-lived signed URL (60 seconds)
  const adminClient = createClient(supabaseUrl, serviceRoleKey)
  const { data: signedData, error: signErr } = await adminClient.storage
    .from('photos')
    .createSignedUrl(photoPath, 60)

  if (signErr || !signedData?.signedUrl) {
    return jsonResponse({ error: 'Not found' }, 404)
  }

  return jsonResponse({ signedUrl: signedData.signedUrl, expiresIn: 60 }, 200)
})
