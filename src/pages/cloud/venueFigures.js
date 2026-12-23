/** G-235 / FR-SW-SVC-042: the venue figures a Venue Administrator or Account Owner reads, kept apart to test. */

const pct = (n) => `${(Number(n || 0) * 100).toFixed(1)}%`
const count = (n) => String(Number(n) || 0)

/** The cards, in catalog order; the definition is the cloud's, shown on hover. */
const CARDS = [
  ['utilization', 'Utilization', pct],
  ['sessionsPerDeviceDay', 'Sessions per machine per day', (n) => (Number(n) || 0).toFixed(2)],
  ['revenuePerSession', 'Revenue per session', (n) => `$${(Number(n) || 0).toFixed(2)}`],
  ['noShowRate', 'No-show rate', pct],
  ['rebookRate', 'Rebook rate', pct],
  ['newPlayers', 'New Players', count],
  ['returningPlayers', 'Returning Players', count],
]

export const FIGURE_PERIODS = [
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
]

/** The from/to query for a period ending now. */
export function periodRange(days, now = Date.now()) {
  return { from: new Date(now - days * 86400000).toISOString(), to: new Date(now).toISOString() }
}

/** Display cards and the minutes per title, longest first. */
export function venueFigureCards(figures) {
  if (!figures) return { cards: [], titles: [] }
  const definitions = figures.definitions || {}
  const cards = CARDS.map(([key, label, format]) => ({ key, label, value: format(figures[key]), definition: definitions[key] || '' }))
  const titles = [...(figures.minutesByTitle || [])]
    .sort((a, b) => (Number(b.minutes) || 0) - (Number(a.minutes) || 0))
    .map((row) => ({ mediaId: row.mediaId, minutes: Math.round(Number(row.minutes) || 0) }))
  return { cards, titles, titlesDefinition: definitions.minutesByTitle || '' }
}

/** A file name for the CSV export: venue and the period's dates. */
export function figuresCsvName(venueId, from, to) {
  const day = (v) => String(v || '').slice(0, 10)
  return `venue-figures-${venueId || 'venue'}-${day(from)}-to-${day(to)}.csv`
}
