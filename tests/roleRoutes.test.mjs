import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  getAllowedPaths,
  getRoleHomePath,
  getRoleNavItems,
  isPathAllowed,
  roleHasDashboard,
  ROLE_HOME,
  ROLE_LABELS,
  ROLE_NAVIGATION,
  ROLE_ROUTE_PATHS,
  ROUTE_META,
} from '../src/lib/roleRoutes.js'

const ROLES = [
  'etudiant',
  'enseignant',
  'ats',
  'chef_departement',
  'faculte',
  'rectorat',
]

describe('Role sheet', () => {
  it('declares every application role with a French label and a landing page', () => {
    for (const role of ROLES) {
      assert.ok(ROLE_LABELS[role], `missing label for ${role}`)
      assert.ok(ROLE_HOME[role], `missing home for ${role}`)
      assert.ok(Array.isArray(ROLE_ROUTE_PATHS[role]), `missing routes for ${role}`)
    }
  })

  it('only gives the dashboard to Faculté and Rectorat', () => {
    for (const role of ROLES) {
      assert.equal(
        roleHasDashboard(role),
        role === 'faculte' || role === 'rectorat',
        `unexpected dashboard flag for ${role}`,
      )
    }
  })

  it('keeps notifications available to every role', () => {
    for (const role of ROLES) {
      assert.ok(
        isPathAllowed(role, '/notifications'),
        `notifications missing for ${role}`,
      )
    }
  })

  it('redirects every role to a page it can open', () => {
    for (const role of ROLES) {
      const home = getRoleHomePath(role)
      assert.ok(
        home === '/' ? roleHasDashboard(role) : isPathAllowed(role, home),
        `${role} cannot open its own home ${home}`,
      )
    }
  })
})

describe('Student and teacher restrictions', () => {
  const requesterPages = [
    '/rechercher-salle',
    '/mes-reservations',
    '/signaler-panne',
    '/calendrier',
    '/notifications',
  ]

  it('limits students to room search, their bookings, fault reporting and notifications', () => {
    assert.deepEqual(getAllowedPaths('etudiant'), [
      '/rechercher-salle',
      '/mes-reservations',
      '/signaler-panne',
      '/notifications',
    ])
    for (const page of ['/demandes-a-valider', '/arbitrages', '/salles', '/maintenance']) {
      assert.equal(isPathAllowed('etudiant', page), false)
    }
  })

  it('never lets a student see another role dashboard', () => {
    assert.equal(roleHasDashboard('etudiant'), false)
    assert.equal(getRoleHomePath('etudiant'), '/rechercher-salle')
  })

  it('gives teachers the requester pages without management pages', () => {
    for (const page of requesterPages) {
      assert.ok(isPathAllowed('enseignant', page), `missing ${page}`)
    }
    for (const page of ['/demandes-a-valider', '/arbitrages', '/salles', '/maintenance', '/regles-priorite']) {
      assert.equal(isPathAllowed('enseignant', page), false)
    }
    assert.equal(roleHasDashboard('enseignant'), false)
  })
})

describe('ATS restrictions', () => {
  it('exposes common-room validation and arbitration, maintenance and notifications', () => {
    assert.deepEqual(getAllowedPaths('ats'), [
      '/demandes-a-valider',
      '/arbitrages',
      '/maintenance',
      '/notifications',
    ])
  })

  it('does not expose requester or room-manager pages', () => {
    for (const page of [
      '/rechercher-salle',
      '/mes-reservations',
      '/signaler-panne',
      '/salles',
      '/calendrier',
      '/api-integrations',
    ]) {
      assert.equal(isPathAllowed('ats', page), false, `ATS must not reach ${page}`)
    }
  })

  it('lands on maintenance without a dashboard', () => {
    assert.equal(getRoleHomePath('ats'), '/maintenance')
    assert.equal(roleHasDashboard('ats'), false)
  })
})

describe('Department head and faculty', () => {
  it('scopes the department head to the department queue and rooms', () => {
    assert.equal(getRoleHomePath('chef_departement'), '/demandes-a-valider')
    for (const page of [
      '/affectation-cours',
      '/salles-departement',
      '/demandes-a-valider',
      '/arbitrages',
      '/calendrier',
      '/maintenance',
      '/signaler-panne',
      '/notifications',
    ]) {
      assert.ok(isPathAllowed('chef_departement', page), `missing ${page}`)
    }
    for (const page of ['/rechercher-salle', '/mes-reservations', '/repartition-salles', '/regles-priorite']) {
      assert.equal(isPathAllowed('chef_departement', page), false)
    }
    assert.equal(roleHasDashboard('chef_departement'), false)
  })

  it('gives the dean the common-room queue, faculty dashboard and room distribution', () => {
    assert.equal(roleHasDashboard('faculte'), true)
    assert.equal(getRoleHomePath('faculte'), '/')
    for (const page of ['/demandes-a-valider', '/repartition-salles', '/arbitrages', '/salles', '/calendrier', '/notifications']) {
      assert.ok(isPathAllowed('faculte', page), `missing ${page}`)
    }
    for (const page of ['/rechercher-salle', '/mes-reservations', '/signaler-panne', '/regles-priorite']) {
      assert.equal(isPathAllowed('faculte', page), false)
    }
  })
})

describe('Rectorate', () => {
  it('keeps the global dashboard, priority rules and room register', () => {
    assert.equal(roleHasDashboard('rectorat'), true)
    assert.equal(getRoleHomePath('rectorat'), '/')
    for (const page of [
      '/salles',
      '/arbitrages',
      '/calendrier',
      '/regles-priorite',
      '/maintenance',
      '/signaler-panne',
      '/api-integrations',
      '/notifications',
    ]) {
      assert.ok(isPathAllowed('rectorat', page), `missing ${page}`)
    }
    for (const page of ['/rechercher-salle', '/mes-reservations', '/demandes-a-valider', '/repartition-salles']) {
      assert.equal(isPathAllowed('rectorat', page), false)
    }
  })
})

describe('Central consistency', () => {
  it('derives the sidebar from the same allowed routes', () => {
    for (const role of ROLES) {
      assert.deepEqual(
        getRoleNavItems(role).map((item) => item.path),
        getAllowedPaths(role),
      )
      for (const item of ROLE_NAVIGATION[role]) {
        assert.ok(isPathAllowed(role, item.path), `${role} sidebar exposes ${item.path}`)
        assert.ok(item.label, `missing sidebar label for ${item.path}`)
      }
    }
  })

  it('points every declared page at real metadata', () => {
    for (const [role, paths] of Object.entries(ROLE_ROUTE_PATHS)) {
      for (const path of paths) {
        assert.ok(ROUTE_META[path], `${role} references unknown page ${path}`)
      }
    }
  })

  it('has no unknown role in the configuration', () => {
    for (const role of Object.keys(ROLE_ROUTE_PATHS)) {
      assert.ok(ROLES.includes(role), `unknown role ${role}`)
    }
  })
})
