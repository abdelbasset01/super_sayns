import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Play, Plug, RefreshCw } from 'lucide-react'
import Button from '../components/ui/Button'
import { FormField, SelectInput, TextInput } from '../components/ui/FormField'
import PageHeader from '../components/ui/PageHeader'
import StatusBadge from '../components/ui/StatusBadge'
import { roomAvailability, supabase } from '../lib/api'

function getTomorrowDate() {
  return new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10)
}

export default function ApiIntegrationsPage() {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://<votre-projet>.supabase.co'

  // Simulateur R2 / R6
  const [sourceModule, setSourceModule] = useState('r2')
  const [date, setDate] = useState(getTomorrowDate)
  const [startTime, setStartTime] = useState('10:00')
  const [endTime, setEndTime] = useState('11:30')
  const [minCapacity, setMinCapacity] = useState('30')

  const [ap01Loading, setAp01Loading] = useState(false)
  const [ap01Result, setAp01Result] = useState(null)
  const [ap01Ms, setAp01Ms] = useState(null)
  const [ap01Error, setAp01Error] = useState('')

  const [selectedRoomId, setSelectedRoomId] = useState('')
  const [purpose, setPurpose] = useState('[R2] Cours Algorithmique L2')
  const [headcount, setHeadcount] = useState('30')
  const [idemKey, setIdemKey] = useState(() => `r2-demo-${Date.now()}`)

  const [ap02Loading, setAp02Loading] = useState(false)
  const [ap02Result, setAp02Result] = useState(null)
  const [ap02Error, setAp02Error] = useState('')
  const [copiedId, setCopiedId] = useState('')

  const usageType = sourceModule === 'r6' ? 'evenement' : 'cours'

  const handleModuleChange = (val) => {
    setSourceModule(val)
    setPurpose(
      val === 'r6'
        ? '[R6] Colloque scientifique international'
        : '[R2] Cours Algorithmique L2',
    )
    setIdemKey(`${val}-demo-${Date.now()}`)
    setAp02Result(null)
  }

  const handleTestAp01 = async () => {
    setAp01Error('')
    setAp01Loading(true)
    const t0 = performance.now()
    try {
      const startIso = `${date}T${startTime}:00+01:00`
      const endIso = `${date}T${endTime}:00+01:00`
      const rows = await roomAvailability(
        startIso,
        endIso,
        minCapacity ? Number(minCapacity) : null,
        ['projecteur'],
        null,
        null,
        false,
      )
      setAp01Ms(Math.round(performance.now() - t0))
      setAp01Result(rows)
      const firstFree = rows.find((r) => r.availability === 'libre') || rows[0]
      if (firstFree) setSelectedRoomId(String(firstFree.room_id))
    } catch (err) {
      setAp01Error(err.message || 'Erreur AP-01')
    } finally {
      setAp01Loading(false)
    }
  }

  const handleTestAp02 = async () => {
    setAp02Error('')
    if (!selectedRoomId) {
      setAp02Error('Lancez d’abord AP-01 pour sélectionner une salle.')
      return
    }
    setAp02Loading(true)
    try {
      const { data, error } = await supabase.rpc('request_booking', {
        p_room: Number(selectedRoomId),
        p_start: `${date}T${startTime}:00+01:00`,
        p_end: `${date}T${endTime}:00+01:00`,
        p_purpose: purpose.trim(),
        p_usage: usageType,
        p_headcount: Number(headcount) || 1,
        p_equipment: ['projecteur'],
        p_idem: idemKey.trim() || null,
        p_source: sourceModule,
      })
      if (error) throw new Error(error.message)
      setAp02Result(data)
    } catch (err) {
      setAp02Error(err.message || 'Erreur AP-02')
    } finally {
      setAp02Loading(false)
    }
  }

  const curlAp01 = useMemo(
    () =>
      `curl -X POST "${baseUrl}/rest/v1/rpc/room_availability" \\\n  -H "apikey: <SUPABASE_ANON_KEY>" \\\n  -H "Authorization: Bearer <ACCESS_TOKEN>" \\\n  -H "Content-Type: application/json" \\\n  -d '{"p_start":"${date}T${startTime}:00+01:00","p_end":"${date}T${endTime}:00+01:00","p_min_capacity":${Number(minCapacity) || 30}}'`,
    [baseUrl, date, startTime, endTime, minCapacity],
  )

  const handleCopy = (id, text) => {
    navigator.clipboard?.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(''), 1500)
  }

  return (
    <div className="space-y-5 text-left">
      <PageHeader
        title="API & Intégrations (R2 / R6)"
        subtitle="Connectez les modules externes du PUI (R2 Emploi du temps, R6 Événements scientifiques) à l'API R13 (AP-01 & AP-02)."
      />

      {/* Cartes des endpoints OpenAPI */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StatusBadge label="AP-01" tone="info" />
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Disponibilité des salles
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('ap01', curlAp01)}
              className="inline-flex items-center gap-1 rounded border border-[var(--color-border)] px-2 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
            >
              {copiedId === 'ap01' ? (
                <Check className="h-3 w-3 text-[var(--color-status-success-text)]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copiedId === 'ap01' ? 'Copié' : 'Copier cURL'}
            </button>
          </div>
          <code className="block rounded bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--color-primary)] break-all">
            POST {baseUrl}/rest/v1/rpc/room_availability
          </code>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Retourne <code>libre</code>, <code>occupe</code> ou <code>maintenance</code> selon le créneau, la capacité et les équipements demandés.
          </p>
        </div>

        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StatusBadge label="AP-02" tone="success" />
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Réservation R2 / R6 (Idempotente)
              </h2>
            </div>
            <span className="text-[11px] text-[var(--color-text-muted)]">
              OpenAPI : <code>docs/openapi.yaml</code>
            </span>
          </div>
          <code className="block rounded bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--color-primary)] break-all">
            POST {baseUrl}/rest/v1/rpc/request_booking
          </code>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Applique les mêmes règles métier (capacité, zéro double réservation PostgreSQL, priorités, arbitrage) avec clé d’idempotence <code>p_idem</code>.
          </p>
        </div>
      </div>

      {/* Simulateur interactif R2 / R6 */}
      <section className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
          <div className="flex items-center gap-2">
            <Plug className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Testeur en direct — Client externe (R2 / R6)
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleModuleChange('r2')}
              className={`rounded px-3 py-1 text-xs font-medium ${
                sourceModule === 'r2'
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'border border-[var(--color-border)] text-[var(--color-text-secondary)]'
              }`}
            >
              R2 — Emploi du temps (cours)
            </button>
            <button
              type="button"
              onClick={() => handleModuleChange('r6')}
              className={`rounded px-3 py-1 text-xs font-medium ${
                sourceModule === 'r6'
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'border border-[var(--color-border)] text-[var(--color-text-secondary)]'
              }`}
            >
              R6 — Événements (evenement)
            </button>
          </div>
        </div>

        {/* Étape 1 : AP-01 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5 sm:items-end">
          <FormField label="Date" htmlFor="api-date">
            <TextInput
              id="api-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </FormField>
          <FormField label="Début" htmlFor="api-start">
            <TextInput
              id="api-start"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </FormField>
          <FormField label="Fin" htmlFor="api-end">
            <TextInput
              id="api-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </FormField>
          <FormField label="Capacité min." htmlFor="api-cap">
            <TextInput
              id="api-cap"
              type="number"
              min={1}
              value={minCapacity}
              onChange={(e) => setMinCapacity(e.target.value)}
            />
          </FormField>
          <Button
            type="button"
            variant="primary"
            onClick={handleTestAp01}
            disabled={ap01Loading}
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {ap01Loading ? 'Requête...' : 'Tester AP-01'}
          </Button>
        </div>

        {ap01Error && (
          <p className="text-xs text-[var(--color-status-danger-text)]">{ap01Error}</p>
        )}

        {ap01Result && (
          <div className="space-y-3 rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--color-text-primary)]">
                Réponse AP-01 : {ap01Result.length} salle(s) ({ap01Ms} ms)
              </span>
              <span className="text-[var(--color-text-secondary)]">
                Libres : {ap01Result.filter((r) => r.availability === 'libre').length} •
                Occupées : {ap01Result.filter((r) => r.availability === 'occupe').length} •
                Maintenance : {ap01Result.filter((r) => r.availability === 'maintenance').length}
              </span>
            </div>

            {/* Étape 2 : AP-02 */}
            <div className="grid grid-cols-1 gap-3 border-t border-[var(--color-border)] pt-3 sm:grid-cols-4 sm:items-end">
              <FormField label="Salle cible (AP-02)" htmlFor="api-room">
                <SelectInput
                  id="api-room"
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                >
                  {ap01Result.slice(0, 20).map((r) => (
                    <option key={r.room_id} value={r.room_id}>
                      {r.code} ({r.availability}, max {r.capacity_max} pl.)
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField label="Objet / Motif" htmlFor="api-purpose">
                <TextInput
                  id="api-purpose"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                />
              </FormField>

              <FormField label="Effectif" htmlFor="api-hc">
                <TextInput
                  id="api-hc"
                  type="number"
                  min={1}
                  value={headcount}
                  onChange={(e) => setHeadcount(e.target.value)}
                />
              </FormField>

              <Button
                type="button"
                variant="primary"
                onClick={handleTestAp02}
                disabled={ap02Loading}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {ap02Loading ? 'Envoi...' : `Réserver via AP-02 (${sourceModule.toUpperCase()})`}
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-text-secondary)]">
              <span>Clé d’idempotence (<code>p_idem</code>) :</span>
              <code className="rounded bg-[var(--color-bg-surface)] px-1.5 py-0.5">{idemKey}</code>
              <button
                type="button"
                onClick={() => setIdemKey(`${sourceModule}-demo-${Date.now()}`)}
                className="inline-flex items-center gap-1 text-[var(--color-primary)] hover:underline"
              >
                <RefreshCw className="h-3 w-3" />
                Nouvelle clé
              </button>
            </div>
          </div>
        )}

        {ap02Error && (
          <p className="text-xs text-[var(--color-status-danger-text)]">{ap02Error}</p>
        )}

        {ap02Result && (
          <div className="space-y-2 rounded border border-[var(--color-status-success-border)] bg-[var(--color-status-success-bg)]/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                Réponse JSON AP-02 ({sourceModule.toUpperCase()}) :
              </span>
              <Link
                to="/calendrier"
                className="text-xs font-medium text-[var(--color-primary)] underline"
              >
                Voir le résultat dans le Calendrier →
              </Link>
            </div>
            <pre className="overflow-x-auto rounded bg-[var(--color-bg-surface)] p-2.5 text-xs text-[var(--color-text-primary)]">
              {JSON.stringify(ap02Result, null, 2)}
            </pre>
          </div>
        )}
      </section>
    </div>
  )
}
