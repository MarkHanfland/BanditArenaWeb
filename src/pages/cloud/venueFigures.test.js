import assert from 'node:assert/strict'
import test from 'node:test'
import { figuresCsvName, periodRange, venueFigureCards } from './venueFigures.js'

test('G-235: venue figures show as cards with the cloud\'s definition on hover', () => {
  const { cards, titles, titlesDefinition } = venueFigureCards({
    utilization: 0.1234,
    sessionsPerDeviceDay: 3,
    revenuePerSession: 24.5,
    noShowRate: 0.05,
    rebookRate: 0.4,
    newPlayers: 7,
    returningPlayers: 3,
    minutesByTitle: [{ mediaId: 'a', minutes: 12.4 }, { mediaId: 'b', minutes: 40.6 }],
    definitions: { utilization: 'Booked minutes ÷ open minutes', minutesByTitle: 'Timeline minutes per title' },
  })
  assert.deepEqual(cards.map((c) => c.value), ['12.3%', '3.00', '$24.50', '5.0%', '40.0%', '7', '3'])
  assert.equal(cards[0].definition, 'Booked minutes ÷ open minutes')
  assert.equal(cards[1].definition, '')
  assert.deepEqual(titles, [{ mediaId: 'b', minutes: 41 }, { mediaId: 'a', minutes: 12 }])
  assert.equal(titlesDefinition, 'Timeline minutes per title')
  assert.deepEqual(venueFigureCards(null), { cards: [], titles: [] })
})

test('G-235: a period ends now, and the export is named for the venue and dates', () => {
  const now = Date.parse('2026-12-22T12:00:00Z')
  const range = periodRange(7, now)
  assert.equal(range.from, '2026-12-15T12:00:00.000Z')
  assert.equal(range.to, '2026-12-22T12:00:00.000Z')
  assert.equal(figuresCsvName('venue-l5-a1', range.from, range.to), 'venue-figures-venue-l5-a1-2026-12-15-to-2026-12-22.csv')
})
