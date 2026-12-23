/**
 * Venue Settings as short sections (FR-SW-UI-022, FR-SW-CFG-009). Each section saves by itself and sends
 * only the values that changed, so one save never rewrites another setting.
 */
import { cancellationFormFromVenue, cancellationPatch, hoursProblem } from '../venueCancellation.js'
import { safetyFormFromVenue, safetyPatch, speedProblem } from '../venueSafety.js'

export const DAYS = [
  ['monday', 'Monday'],
  ['tuesday', 'Tuesday'],
  ['wednesday', 'Wednesday'],
  ['thursday', 'Thursday'],
  ['friday', 'Friday'],
  ['saturday', 'Saturday'],
  ['sunday', 'Sunday'],
]

export const DEFAULT_RIDE_SECONDS = 240

/** Whole-number fields: the limits shown beside them, and the value used when nothing is stored. */
export const NUMBER_FIELDS = {
  turnoverMinutes: { min: 0, max: 30, unit: 'minutes', fallback: 5 },
  targetCycleSeconds: { min: 180, max: 600, unit: 'seconds', optional: true },
  targetTurnoverSeconds: { min: 30, max: 180, unit: 'seconds', fallback: 60 },
  boardingTimeoutSeconds: { min: 30, max: 120, unit: 'seconds', fallback: 60 },
  maxAdhocGroupSize: { min: 1, max: 100, unit: 'riders', fallback: 6 },
}

const SECTION_FIELDS = {
  hours: ['week', 'holidays', 'timezone'],
  booking: [
    'published', 'bookingIncrementMinutes', 'turnoverMinutes', 'sessionPrice', 'mediaLibraryPricingMode',
    'playerCommerce', 'collectionRule', 'depositAmount', 'passType',
  ],
  cancellations: ['playerCancelUntil', 'individualHoldHours', 'groupLateHours', 'groupAcceptHours'],
  ride: ['targetCycleSeconds', 'targetTurnoverSeconds', 'boardingTimeoutSeconds', 'maxAdhocGroupSize'],
  safety: ['safetyStopReset', 'safetyStopResetHoldSeconds', 'maxPlayerSpeedMps'],
  group: ['groupTransport'],
}

/** G-241 / FR-SW-PLAY-011: how a group's machines reach the host's title. */
export const GROUP_TRANSPORTS = [
  {
    value: 'auto',
    label: 'Direct on the venue network',
    description: 'Member machines connect straight to the host on the venue network. Use this when the machines can reach each other.',
  },
  {
    value: 'relay_only',
    label: 'Through a relay only',
    description: 'For a network that keeps machines apart. Group titles cannot connect until a relay is provided.',
  },
]

/** The sections one venue has. A ride section also shows where a single machine runs as a ride. */
export function sectionsFor(profile, { rides = 0 } = {}) {
  const ride = { id: 'ride', label: 'Ride and queue' }
  const safety = { id: 'safety', label: 'Safety' }
  const type = { id: 'type', label: 'Venue type' }
  const hours = { id: 'hours', label: 'Hours' }
  if (profile === 'home') return [type, { id: 'home', label: 'Solo mode' }, safety]
  if (profile === 'theme_park') return [type, hours, ride, safety]
  const group = { id: 'group', label: 'Group play' }
  return [
    type,
    hours,
    { id: 'booking', label: profile === 'training' ? 'Sessions' : 'Booking and prices' },
    { id: 'cancellations', label: 'Cancellations' },
    { id: 'schedule', label: 'Booking system' },
    ...(rides ? [ride] : []),
    group,
    safety,
  ]
}

export function profileOf(venue) {
  if (venue?.siteKind === 'home') return 'home'
  return ['booking', 'theme_park', 'training', 'home'].includes(venue?.policyProfile) ? venue.policyProfile : 'booking'
}

/** The machines that run as rides: all of them at a Theme Park, or the ones set to at another venue. */
export function rideMachines(venue) {
  const machines = venue?.machines || []
  return profileOf(venue) === 'theme_park' ? machines : machines.filter((machine) => machine.policyProfile === 'theme_park')
}

function weekOf(venue) {
  const { weekly = {}, open = '09:00', close = '21:00' } = venue?.openingHours || {}
  return Object.fromEntries(DAYS.map(([day]) => {
    const stored = weekly?.[day]
    return [day, { open: stored?.open || open, close: stored?.close || close, closed: stored?.closed === true }]
  }))
}

const money = (value) => (value == null || value === '' || !Number.isFinite(Number(value)) ? '' : Number(value).toFixed(2))

export function settingsForm(venue) {
  const increment = Number(venue?.bookingIncrementMinutes)
  const numbers = Object.fromEntries(Object.entries(NUMBER_FIELDS).map(([field, { fallback, optional }]) => [
    field, venue?.[field] != null ? String(venue[field]) : (optional ? '' : String(fallback)),
  ]))
  const rides = rideMachines(venue).length
  // Until a venue chooses, its largest party is 6, or every machine when it has fewer.
  if (venue?.maxAdhocGroupSize == null && rides) numbers.maxAdhocGroupSize = String(Math.min(NUMBER_FIELDS.maxAdhocGroupSize.fallback, rides))
  return {
    ...numbers,
    week: weekOf(venue),
    holidays: Array.isArray(venue?.holidays) ? [...venue.holidays].sort() : [],
    timezone: venue?.timezone || '',
    published: venue?.published !== false,
    bookingIncrementMinutes: Number.isInteger(increment) && increment >= 5 && increment <= 120 ? increment : 30,
    sessionPrice: money(venue?.sessionPrice),
    depositAmount: money(venue?.depositAmount),
    collectionRule: ['pay_in_full', 'deposit', 'card_on_file'].includes(venue?.collectionRule) ? venue.collectionRule : 'pay_in_full',
    playerCommerce: venue?.playerCommerce !== false,
    passType: venue?.passType || (profileOf(venue) === 'training' ? 'booking_token' : 'rotating'),
    mediaLibraryPricingMode: venue?.mediaLibraryPricingMode === 'per_title' ? 'per_title' : 'flat_slot',
    ...cancellationFormFromVenue(venue),
    ...safetyFormFromVenue(venue),
    groupTransport: venue?.groupTransport === 'relay_only' ? 'relay_only' : 'auto',
  }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** A closing time earlier than the opening time is on the next day. */
export function closesNextDay(day) {
  return Boolean(day && !day.closed && day.close !== '24:00' && day.close < day.open)
}

function moneyProblem(text) {
  const value = String(text ?? '').trim()
  return value === '' || /^\d+(\.\d{1,2})?$/.test(value) ? '' : 'Enter an amount such as 25 or 25.50, or leave it blank.'
}

function numberProblem(field, text, max) {
  const { min, max: limit, unit, optional } = NUMBER_FIELDS[field]
  const top = field === 'maxAdhocGroupSize' && max ? max : limit
  const value = String(text ?? '').trim()
  if (value === '' && optional) return ''
  return /^\d+$/.test(value) && Number(value) >= min && Number(value) <= top ? '' : `Enter a whole number from ${min} to ${top} ${unit}.`
}

/** The same limits where a ride length is typed on another screen. */
export const rideLengthProblem = (text) => numberProblem('targetCycleSeconds', text)

/**
 * What is wrong in one section, by field. Only a value the person changed is checked, so a stored value that
 * a newer limit would refuse does not block an unrelated save.
 */
export function sectionProblems(section, form, venue) {
  const before = settingsForm(venue)
  const found = {}
  const check = (field, message) => {
    if (message && !same(form[field], before[field])) found[field] = message
  }
  const fields = SECTION_FIELDS[section] || []
  for (const field of fields) {
    if (NUMBER_FIELDS[field]) check(field, numberProblem(field, form[field], rideMachines(venue).length))
    else if (field === 'sessionPrice' || field === 'depositAmount') check(field, moneyProblem(form[field]))
    else if (['individualHoldHours', 'groupLateHours', 'groupAcceptHours'].includes(field)) check(field, hoursProblem(form[field]))
    else if (field === 'maxPlayerSpeedMps') check(field, speedProblem(form[field]))
    else if (field === 'timezone') check(field, form.timezone ? '' : 'Choose a time zone.')
  }
  if (section === 'booking' && !found.depositAmount && form.collectionRule === 'deposit' && !(Number(form.depositAmount) > 0)
    && !(same(form.collectionRule, before.collectionRule) && same(form.depositAmount, before.depositAmount))) {
    found.depositAmount = 'Enter the deposit that is collected at booking.'
  }
  if (section === 'hours') {
    const days = DAYS.filter(([day]) => !form.week[day].closed && form.week[day].open === form.week[day].close
      && !same(form.week[day], before.week[day]))
    if (days.length) found.week = `${days.map(([, label]) => label).join(', ')}: choose two different times, or Closed.`
  }
  return found
}

const asMoney = (text) => (String(text).trim() === '' ? null : Number(text))

/** Only the values that changed in one section, as a PATCH body. */
export function sectionPatch(section, form, venue) {
  if (section === 'safety') return safetyPatch(form, venue)
  if (section === 'cancellations') return cancellationPatch(form, venue)
  const before = settingsForm(venue)
  const patch = {}
  for (const field of SECTION_FIELDS[section] || []) {
    if (same(form[field], before[field])) continue
    if (field === 'week') {
      const first = DAYS.map(([day]) => form.week[day]).find((day) => !day.closed)
      patch.openingHours = {
        open: first?.open || '09:00',
        close: first?.close || '21:00',
        weekly: Object.fromEntries(DAYS.map(([day]) => {
          const { open, close, closed } = form.week[day]
          return [day, closed ? { closed: true } : { open, close }]
        })),
      }
    } else if (field === 'sessionPrice' || field === 'depositAmount') {
      if (asMoney(form[field]) !== asMoney(before[field])) patch[field] = asMoney(form[field])
    } else if (NUMBER_FIELDS[field]) {
      patch[field] = String(form[field]).trim() === '' ? null : Number(form[field])
    } else {
      patch[field] = form[field]
    }
  }
  return patch
}

export const isSectionDirty = (section, form, venue) => Object.keys(sectionPatch(section, form, venue)).length > 0

/** The typed values without one section's, after it is saved or its changes are dropped. */
export function withoutSection(draft, section) {
  const fields = new Set(SECTION_FIELDS[section] || [])
  return Object.fromEntries(Object.entries(draft).filter(([field]) => !fields.has(field)))
}

/** 240 → "4:00 min". Shown beside a length that is typed in seconds. */
export function secondsAsClock(value) {
  const seconds = Number(value)
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  return `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')} min`
}

export const TYPES = {
  booking: {
    label: 'Booking',
    description: 'Players book a time on a machine.',
    changes: [
      'Players book times in the portal, at the hours and prices you set.',
      'The menu shows Reservations, Enrollment / Check-In and Session History.',
      'Each Player needs an account, a signed waiver and a booking to start.',
    ],
  },
  theme_park: {
    label: 'Theme Park',
    description: 'Riders wait in a queue for the next free machine.',
    changes: [
      'Riders join a queue. Nobody can book a time.',
      'Riders are anonymous. No account, waiver or payment is checked in Bandit.',
      'The menu shows Live Queue. Reservations and Enrollment / Check-In are hidden.',
      'Every machine runs the ride chosen in Experience Library.',
    ],
  },
  training: {
    label: 'Training',
    description: 'Trainees run in groups that an Instructor leads.',
    changes: [
      'Trainees are placed in cohorts with a block of time.',
      'The menu shows Cohort Roster in place of Reservations.',
      'A trainee must be on the roster. No payment is checked in Bandit.',
    ],
  },
  home: {
    label: 'Home',
    description: 'A household uses its own machine, with no bookings.',
    changes: [
      'The household starts its own sessions. Nobody can book a time.',
      'The menu shows My Treadmill, Household Players, Safety Incidents and Venue Settings.',
      'Hours, prices and cancellations no longer apply.',
    ],
  },
}

const field = (value) => `"${String(value ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`

/** The bookings that a change cancels or hands over, as a file the venue can keep. */
export function bookingsCsv(bookings) {
  return [
    ['Start', 'End', 'Machine', 'Player', 'Booking ID'],
    ...bookings.map((row) => [row.startTime, row.endTime, row.machineName, row.playerName, row.slotId]),
  ].map((row) => row.map(field).join(',')).join('\r\n')
}

export function bookingWhen(iso, timeZone) {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  const options = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
  try {
    return at.toLocaleString('en-US', { ...options, timeZone: timeZone || undefined })
  } catch {
    return at.toLocaleString('en-US', options)
  }
}

/** 2026-12-25 → "Friday, December 25, 2026". A holiday is a calendar date, with no time zone. */
export function holidayText(date) {
  const at = new Date(`${date}T12:00:00Z`)
  return Number.isNaN(at.getTime()) ? date : at.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  })
}
