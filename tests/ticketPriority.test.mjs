import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CATEGORY_META,
  CATEGORY_PRIORITY,
  URGENCY_TONE,
  categoryPriority,
  computeDueAt,
  dueState,
  previewTicketPriority,
  sortTicketsByCreatedAt,
  sortTicketsByPriority,
  urgencyLabel,
  urgencyTone,
} from '../src/lib/ticketPriority.js'

describe('Category-driven ticket priority & urgency', () => {
  it('maps all 8 categories to the exact expected rank, urgency, and target hours', () => {
    const expected = [
      ['electrical', 1, 'critique', 0],
      ['locks_access', 2, 'critique', 0],
      ['building_plumbing', 3, 'haute', 24],
      ['hvac', 4, 'haute', 24],
      ['lab_sports', 5, 'haute', 24],
      ['audiovisual', 6, 'normale', 72],
      ['it_network', 7, 'normale', 72],
      ['carpentry_glazing', 8, 'faible', 168],
    ]

    assert.equal(Object.keys(CATEGORY_PRIORITY).length, 8)
    assert.equal(CATEGORY_META.length, 8)

    for (const [code, rank, urgency, targetHours] of expected) {
      const resolved = categoryPriority(code)
      assert.deepEqual(resolved, { rank, urgency, targetHours })

      const meta = CATEGORY_META.find((c) => c.code === code)
      assert.ok(meta, `Missing CATEGORY_META entry for ${code}`)
      assert.deepEqual(categoryPriority(meta), { rank, urgency, targetHours })
    }
  })

  it('escalates carpentry_glazing with broken glass / safety hazard to critique rank 1', () => {
    const carpentry = CATEGORY_META.find((c) => c.code === 'carpentry_glazing')
    const normal = previewTicketPriority(carpentry, false)
    assert.deepEqual(normal, {
      rank: 8,
      urgency: 'faible',
      targetHours: 168,
      escalated: false,
    })

    const escalated = previewTicketPriority(carpentry, true)
    assert.deepEqual(escalated, {
      rank: 1,
      urgency: 'critique',
      targetHours: 0,
      escalated: true,
    })
  })

  it('does not escalate non-carpentry categories when safetyHazard is true', () => {
    const itCat = CATEGORY_META.find((c) => c.code === 'it_network')
    const preview = previewTicketPriority(itCat, true)
    assert.deepEqual(preview, {
      rank: 7,
      urgency: 'normale',
      targetHours: 72,
      escalated: false,
    })
  })

  it('maps urgency badges to red, orange, blue, and gray tones', () => {
    assert.deepEqual(URGENCY_TONE, {
      critique: 'danger',
      haute: 'warning',
      normale: 'info',
      faible: 'neutral',
    })
    assert.equal(urgencyLabel('critique'), 'Critique')
    assert.equal(urgencyTone('Critique'), 'danger')
    assert.equal(urgencyTone('Haute'), 'warning')
    assert.equal(urgencyTone('Normale'), 'info')
    assert.equal(urgencyTone('Faible'), 'neutral')
  })

  it('computes due_at timestamps and dueState highlights while ignoring closed tickets', () => {
    const createdAt = new Date('2026-12-01T10:00:00.000Z')
    assert.equal(
      computeDueAt(createdAt, 0).toISOString(),
      '2026-12-01T10:00:00.000Z',
    )
    assert.equal(
      computeDueAt(createdAt, 24).toISOString(),
      '2026-12-02T10:00:00.000Z',
    )
    assert.equal(
      computeDueAt(createdAt, 72).toISOString(),
      '2026-12-04T10:00:00.000Z',
    )
    assert.equal(
      computeDueAt(createdAt, 168).toISOString(),
      '2026-12-08T10:00:00.000Z',
    )

    const now = new Date('2026-12-04T10:00:00.000Z')
    assert.equal(dueState('2026-12-04T09:59:00.000Z', now, 'signale'), 'overdue')
    assert.equal(dueState('2026-12-05T08:00:00.000Z', now, 'en_cours'), 'soon')
    assert.equal(dueState('2026-12-07T10:00:00.000Z', now, 'signale'), 'normal')
    assert.equal(dueState('2026-12-01T10:00:00.000Z', now, 'resolu'), 'normal')
    assert.equal(dueState('2026-12-01T10:00:00.000Z', now, 'Clôturé'), 'normal')
  })

  it('sorts tickets by priority_rank ascending, then oldest created_at first', () => {
    const tickets = [
      { ticket_id: 1, priority_rank: 8, created_at: '2026-12-01T08:00:00Z' },
      { ticket_id: 2, priority_rank: 3, created_at: '2026-12-03T12:00:00Z' },
      { ticket_id: 3, priority_rank: 1, created_at: '2026-12-04T09:00:00Z' },
      { ticket_id: 4, priority_rank: 3, created_at: '2026-12-02T09:00:00Z' },
      { ticket_id: 5, priority_rank: 1, created_at: '2026-12-01T07:00:00Z' },
    ]

    const sorted = sortTicketsByPriority(tickets)
    assert.deepEqual(
      sorted.map((t) => t.ticket_id),
      [5, 3, 4, 2, 1],
    )
  })

  it('sorts maintenance reports newest first with descending id tie-breaker', () => {
    const tickets = [
      { ticket_id: 10, priority_rank: 1, created_at: '2026-12-01T08:00:00Z' },
      { ticket_id: 4, priority_rank: 1, created_at: '2026-12-04T09:00:00Z' },
      { ticket_id: 7, priority_rank: 8, created_at: '2026-12-04T09:00:00Z' },
      { ticket_id: 12, priority_rank: 4, created_at: '2026-12-03T08:00:00Z' },
    ]

    const sorted = sortTicketsByCreatedAt(tickets)
    assert.deepEqual(
      sorted.map((ticket) => ticket.ticket_id),
      [7, 4, 12, 10],
    )
  })
})
