import assert from 'node:assert/strict'
import test from 'node:test'

import { normalizeTirarTimeEquipment, tirarTimeTitle } from './TirarTimeCosmetics.ts'

const champion = {
  pick: { id: 'pick-champion', art: 'item-art/avatar-prisma.webp' },
}

test('converts pick champion into the Prisma avatar frame', () => {
  const result = normalizeTirarTimeEquipment(champion)

  assert.equal(result.pick, undefined)
  assert.deepEqual(result.frame, {
    id: 'pick-champion',
    art: 'frames/avatar-prisma.svg',
    frame: '/shop-t3/assets/frames/avatar-prisma.svg',
  })
  assert.deepEqual(champion, {
    pick: { id: 'pick-champion', art: 'item-art/avatar-prisma.webp' },
  })
})

test('keeps an explicitly equipped avatar frame over pick champion', () => {
  const frame = {
    id: 'frame-inferno',
    art: 'item-art/avatar-inferno.webp',
    frame: '/shop-t3/assets/frames/avatar-inferno.svg',
  }

  const result = normalizeTirarTimeEquipment({ ...champion, frame })

  assert.equal(result.pick, undefined)
  assert.equal(result.frame, frame)
})

test('keeps other pick cards unchanged', () => {
  const equipment = {
    pick: { id: 'pick-phantom', art: 'item-art/pick-phantom.webp' },
  }

  assert.equal(normalizeTirarTimeEquipment(equipment), equipment)
})

test('keeps empty equipment unchanged', () => {
  const equipment = {}

  assert.equal(normalizeTirarTimeEquipment(equipment), equipment)
})

test('returns the equipped title for Tirar Time player cards', () => {
  assert.equal(
    tirarTimeTitle({ title: { id: 'title-awp', art: 'item-art/pick-phantom.webp', effect: 'Dono da AWP' } }),
    'Dono da AWP',
  )
})

test('returns no title when the title slot is not equipped', () => {
  assert.equal(tirarTimeTitle({}), null)
})
