/**
 * G-243 / FR-SW-PLAY-013: what the front desk's group session panel shows and sends. The cloud
 * decides whether a late join or replacement is allowed; these only label and build the request.
 */

const MEMBER_STATUS = {
  playing: 'Playing',
  waiting: 'Waiting to start',
  assigned: 'Assigned, not started',
  away: 'Away, may rejoin',
  finished: 'Finished',
  replaced: 'Replaced',
  left: 'Left',
}

/** How a member's status reads, with its pause state while playing. */
export function memberStatusLabel(member) {
  if (member?.status === 'playing' && member.memberState === 'paused') return 'Paused'
  if (member?.status === 'playing' && member.memberState === 'spectating') return 'Watching'
  return MEMBER_STATUS[member?.status] || member?.status || '—'
}

const IN_GROUP = new Set(['playing', 'waiting', 'assigned', 'away'])

/** The machines a late joiner can go on: at the venue and not holding a member already. */
export function lateJoinMachines(session, machines) {
  const taken = new Set((session?.members || []).filter((m) => IN_GROUP.has(m.status)).map((m) => m.instanceId))
  return (machines || []).filter((machine) => !taken.has(machine.instanceId))
}

/** The machines whose Player can be replaced: the group's own. */
export function replaceableMachines(session) {
  return (session?.members || []).filter((m) => IN_GROUP.has(m.status)).map((m) => m.instanceId)
}

/** The request body for a roster change, or the first problem with the form. */
export function rosterBody(session, form) {
  if (!['late_join', 'replace'].includes(form.action)) return { error: 'Choose late join or replace' }
  if (!form.instanceId) return { error: 'Choose the machine' }
  if (!form.userId) return { error: 'Choose the Player' }
  if ((session?.members || []).some((m) => m.userId === form.userId && IN_GROUP.has(m.status))) {
    return { error: 'That Player is already in this group' }
  }
  return { body: { venueId: session.venueId, instanceId: form.instanceId, userId: form.userId, action: form.action } }
}

const REFUSALS = {
  LATE_JOIN_NOT_ALLOWED: 'This title does not take late joiners.',
  GROUP_NOT_JOINABLE: 'The title has closed the group to new Players for now.',
  MACHINE_IN_GROUP: 'That machine already has a member. Use Replace.',
  GROUP_FULL: 'The group is full for this title.',
  REPLACEMENT_NOT_ALLOWED: 'This title does not allow replacing a Player.',
  NOT_GROUP_MEMBER: 'That machine is not part of this group.',
  ALREADY_IN_GROUP: 'That Player is already in this group.',
  MACHINE_NOT_AT_VENUE: 'That machine is not at this venue.',
  PLAYER_NOT_FOUND: 'That Player was not found.',
  GROUP_SESSION_ENDED: 'This group session has ended.',
}

/** The front desk's words for a refused roster change. */
export function rosterRefusal(result) {
  return REFUSALS[result?.code] || result?.error || 'The change was refused.'
}
