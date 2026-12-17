/** Venue Settings cancellation policy (FR-SW-CFG-013). */

export const PLAYER_CANCEL_RULES = [
  {
    value: 'day_before',
    label: 'Until the day before',
    description: 'Players can cancel until midnight, venue time, before the day of the booking.',
  },
  {
    value: 'late_window',
    label: 'Until the late-cancellation hours begin',
    description: 'Players can cancel only while it is free. After that they call the venue.',
  },
  {
    value: 'start_time',
    label: 'Until the start time',
    description: 'Players can cancel until the session is due to start. A late cancellation still costs the amount below.',
  },
  {
    value: 'staff_only',
    label: 'Staff only',
    description: 'Players cannot cancel in the portal. They call the venue.',
  },
]

const DEFAULT_HOURS = 24

export function cancellationFormFromVenue(venue) {
  const policy = venue?.reservationPolicy || {}
  return {
    playerCancelUntil: PLAYER_CANCEL_RULES.some((rule) => rule.value === policy.playerCancelUntil)
      ? policy.playerCancelUntil
      : 'day_before',
    individualHoldHours: String(policy.individualHoldHours ?? DEFAULT_HOURS),
    groupLateHours: String(policy.groupLateHours ?? policy.groupAcceptHours ?? DEFAULT_HOURS),
    groupAcceptHours: String(policy.groupAcceptHours ?? DEFAULT_HOURS),
  }
}

/** What is wrong with typed hours, or ''. */
export function hoursProblem(text) {
  const value = String(text ?? '').trim()
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 168 ? '' : 'Enter whole hours from 1 to 168.'
}

/** What a late cancellation or a no-show costs, in words. */
export function lateCostText(depositAmount, collectionRule, playerCommerce = true) {
  if (!playerCommerce) return 'Bandit does not collect payment for this venue, so the venue collects any late-cancellation or no-show charge itself.'
  const amount = Number(depositAmount)
  if (depositAmount !== '' && Number.isFinite(amount) && amount > 0) {
    return `A late cancellation or a no-show costs the deposit amount, $${amount.toFixed(2)}.`
  }
  if (collectionRule === 'pay_in_full') {
    return 'No deposit amount is set, so a late cancellation or a no-show costs the full price. Set a deposit amount to charge less.'
  }
  return 'No deposit amount is set, so a late cancellation or a no-show costs nothing.'
}

/** Only the policy values that changed, as a PATCH body. */
export function cancellationPatch(form, venue) {
  const before = cancellationFormFromVenue(venue)
  const policy = {}
  if (form.playerCancelUntil !== before.playerCancelUntil) policy.playerCancelUntil = form.playerCancelUntil
  for (const key of ['individualHoldHours', 'groupLateHours', 'groupAcceptHours']) {
    if (String(form[key]).trim() !== before[key]) policy[key] = Number(form[key])
  }
  return Object.keys(policy).length ? { reservationPolicy: policy } : {}
}
