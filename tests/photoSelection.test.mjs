import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  MAX_BREAKDOWN_PHOTOS,
  partitionPhotoFiles,
} from '../src/lib/imageCompression.js'

describe('Breakdown photo selection limits', () => {
  it('enforces the 3-photo maximum when slots are empty or partially filled', () => {
    assert.equal(MAX_BREAKDOWN_PHOTOS, 3)

    const fourFiles = [{ name: 'a.jpg' }, { name: 'b.jpg' }, { name: 'c.jpg' }, { name: 'd.jpg' }]
    const first = partitionPhotoFiles(fourFiles, 0)
    assert.equal(first.remaining, 3)
    assert.equal(first.truncated, true)
    assert.deepEqual(
      first.filesToProcess.map((f) => f.name),
      ['a.jpg', 'b.jpg', 'c.jpg'],
    )

    const second = partitionPhotoFiles(fourFiles, 2)
    assert.equal(second.remaining, 1)
    assert.equal(second.truncated, true)
    assert.deepEqual(
      second.filesToProcess.map((f) => f.name),
      ['a.jpg'],
    )

    const full = partitionPhotoFiles([{ name: 'x.jpg' }], 3)
    assert.equal(full.remaining, 0)
    assert.equal(full.truncated, true)
    assert.deepEqual(full.filesToProcess, [])
  })

  it('does not truncate when selection fits within remaining slots', () => {
    const twoFiles = [{ name: 'a.jpg' }, { name: 'b.jpg' }]
    const res = partitionPhotoFiles(twoFiles, 1)
    assert.equal(res.remaining, 2)
    assert.equal(res.truncated, false)
    assert.equal(res.filesToProcess.length, 2)
  })
})
