import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bookingsCsv, closesNextDay, holidayText, isSectionDirty, profileOf, rideMachines, secondsAsClock, sectionPatch,
  sectionProblems, sectionsFor, settingsForm, withoutSection,
} from './venueSettingsForm.js'

const ids = (profile, options) => sectionsFor(profile, options).map((item) => item.id)
const edit = (venue, change) => ({ ...settingsForm(venue), ...change })

test('FR-SW-UI-022: each venue type has only its own sections', () => {
  assert.deepEqual(ids('booking'), ['type', 'hours', 'booking', 'cancellations', 'schedule', 'group', 'safety'])
  assert.deepEqual(ids('theme_park'), ['type', 'hours', 'ride', 'safety'])
  assert.deepEqual(ids('training'), ['type', 'hours', 'booking', 'cancellations', 'schedule', 'group', 'safety'])
  assert.deepEqual(ids('home'), ['type', 'home', 'safety'])
  // A Booking venue with one machine that runs as a ride sets that ride up too.
  assert.ok(ids('booking', { rides: 1 }).includes('ride'))
})

test('a home site is a home, whatever its stored type', () => {
  assert.equal(profileOf({ siteKind: 'home', policyProfile: 'booking' }), 'home')
  assert.equal(profileOf({}), 'booking')
  const machines = [{ instanceId: 'a' }, { instanceId: 'b', policyProfile: 'theme_park' }]
  assert.equal(rideMachines({ policyProfile: 'theme_park', machines }).length, 2)
  assert.equal(rideMachines({ policyProfile: 'booking', machines }).length, 1)
})

test('a section sends only what changed, and nothing when nothing did', () => {
  const venue = { policyProfile: 'theme_park', targetTurnoverSeconds: 45, boardingTimeoutSeconds: 60, machines: [{}, {}, {}] }
  assert.deepEqual(sectionPatch('ride', settingsForm(venue), venue), {})
  assert.deepEqual(sectionPatch('ride', edit(venue, { boardingTimeoutSeconds: '90' }), venue), { boardingTimeoutSeconds: 90 })
  // Work in one section never goes with another section's save.
  const both = edit(venue, { boardingTimeoutSeconds: '90', safetyStopReset: 'player_or_operator' })
  assert.deepEqual(sectionPatch('ride', both, venue), { boardingTimeoutSeconds: 90 })
  assert.deepEqual(sectionPatch('safety', both, venue), { safetyStopReset: 'player_or_operator' })
  assert.equal(isSectionDirty('hours', both, venue), false)
})

test('the ride length is typed in seconds, from 180 to 600, and blank uses the title', () => {
  const venue = { policyProfile: 'theme_park', targetCycleSeconds: 300, machines: [{}] }
  const patch = (text) => sectionPatch('ride', edit(venue, { targetCycleSeconds: text }), venue)
  const problem = (text) => sectionProblems('ride', edit(venue, { targetCycleSeconds: text }), venue).targetCycleSeconds
  assert.deepEqual(patch('200'), { targetCycleSeconds: 200 })
  assert.deepEqual(patch(''), { targetCycleSeconds: null })
  for (const good of ['180', '600', '']) assert.equal(problem(good), undefined)
  for (const bad of ['179', '601', '4:00', '200.5']) assert.match(problem(bad), /180 to 600 seconds/)
  assert.equal(secondsAsClock(240), '4:00 min')
  assert.equal(secondsAsClock(245), '4:05 min')
})

test('a cleared or wrong number is refused, never stored as a default', () => {
  const venue = { policyProfile: 'theme_park', machines: [{}, {}, {}] }
  const problems = (change) => sectionProblems('ride', edit(venue, change), venue)
  assert.match(problems({ targetTurnoverSeconds: '' }).targetTurnoverSeconds, /30 to 180/)
  assert.match(problems({ maxAdhocGroupSize: '4' }).maxAdhocGroupSize, /1 to 3 riders/)
  assert.equal(settingsForm(venue).maxAdhocGroupSize, '3')
  // A stored party that is now larger than the machines does not block another change.
  venue.maxAdhocGroupSize = 6
  assert.deepEqual(problems({ boardingTimeoutSeconds: '45' }), {})
})

test('prices: blank is not set, and a deposit rule needs a deposit', () => {
  const venue = { policyProfile: 'booking', sessionPrice: 25 }
  assert.deepEqual(sectionPatch('booking', edit(venue, { sessionPrice: '' }), venue), { sessionPrice: null })
  assert.deepEqual(sectionPatch('booking', edit(venue, { sessionPrice: '25' }), venue), {})
  assert.deepEqual(sectionPatch('booking', edit(venue, { sessionPrice: '30.50', published: false }), venue), { sessionPrice: 30.5, published: false })
  assert.ok(sectionProblems('booking', edit(venue, { collectionRule: 'deposit' }), venue).depositAmount)
  assert.deepEqual(sectionProblems('booking', edit(venue, { collectionRule: 'deposit', depositAmount: '10' }), venue), {})
  assert.ok(sectionProblems('booking', edit(venue, { sessionPrice: '2x' }), venue).sessionPrice)
})

test('hours: closing after midnight is the next day, and equal times are refused', () => {
  const venue = { timezone: 'America/Chicago', holidays: ['2026-12-25'], openingHours: { open: '09:00', close: '21:00', weekly: { sunday: { closed: true } } } }
  const form = settingsForm(venue)
  assert.equal(form.week.sunday.closed, true)
  assert.equal(closesNextDay({ open: '18:00', close: '02:00' }), true)
  assert.equal(closesNextDay({ open: '18:00', close: '24:00' }), false)
  const late = edit(venue, { week: { ...form.week, friday: { open: '18:00', close: '02:00', closed: false } } })
  assert.deepEqual(sectionProblems('hours', late, venue), {})
  const patch = sectionPatch('hours', late, venue)
  assert.deepEqual(Object.keys(patch), ['openingHours'])
  assert.deepEqual(patch.openingHours.weekly.friday, { open: '18:00', close: '02:00' })
  assert.deepEqual(patch.openingHours.weekly.sunday, { closed: true })
  const equal = edit(venue, { week: { ...form.week, monday: { open: '09:00', close: '09:00', closed: false } } })
  assert.match(sectionProblems('hours', equal, venue).week, /Monday/)
  assert.deepEqual(sectionPatch('hours', edit(venue, { holidays: [] }), venue), { holidays: [] })
  assert.equal(holidayText('2026-12-25'), 'Friday, December 25, 2026')
})

test('saving one section keeps what is typed in the others', () => {
  const draft = { boardingTimeoutSeconds: '90', safetyStopReset: 'player_or_operator', timezone: 'UTC' }
  assert.deepEqual(withoutSection(draft, 'ride'), { safetyStopReset: 'player_or_operator', timezone: 'UTC' })
})

test('the booking list opens safely in a spreadsheet', () => {
  const csv = bookingsCsv([{ slotId: 's1', startTime: 'a', endTime: 'b', machineName: 'Bay "1"', playerName: '=HYPERLINK("x")' }])
  assert.match(csv, /"Bay ""1"""/)
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/)
})

test('CFG-009: the pass type follows the venue type until the venue chooses, and is sent alone', () => {
  assert.equal(settingsForm({ policyProfile: 'booking' }).passType, 'rotating')
  assert.equal(settingsForm({ policyProfile: 'training' }).passType, 'booking_token')
  const venue = { policyProfile: 'booking', passType: 'rotating' }
  assert.deepEqual(sectionPatch('booking', { ...settingsForm(venue), passType: 'booking_token' }, venue), { passType: 'booking_token' })
})

test('G-241: the group play section sends only a changed transport', () => {
  const venue = { venueId: 'v1', groupTransport: 'auto' }
  const form = { ...settingsForm(venue), groupTransport: 'relay_only' }
  assert.deepEqual(sectionPatch('group', form, venue), { groupTransport: 'relay_only' })
  assert.deepEqual(sectionPatch('group', settingsForm(venue), venue), {})
})
