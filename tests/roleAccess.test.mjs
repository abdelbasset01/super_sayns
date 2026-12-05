import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  getAllowedPrioritiesForRole,
  getDefaultUsageForRole,
} from '../src/lib/priorities.js'

describe('Role priority restrictions', () => {
  it('locks students to free use (libre) only', () => {
    const allowed = getAllowedPrioritiesForRole('etudiant')
    assert.deepEqual(
      allowed.map((p) => p.usage),
      ['libre'],
    )
    assert.equal(getDefaultUsageForRole('etudiant'), 'libre')
  })

  it('prevents teachers from picking student free-use priority unless default', () => {
    const allowed = getAllowedPrioritiesForRole('enseignant')
    assert.equal(allowed.some((p) => p.usage === 'libre'), false)
    assert.deepEqual(
      allowed.map((p) => p.usage),
      ['cours', 'examen', 'evenement', 'reunion'],
    )
  })
})
