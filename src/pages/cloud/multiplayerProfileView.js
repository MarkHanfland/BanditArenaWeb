/**
 * G-244 / FR-SW-PLAY-003: how a title's multiplayer profile reads on the Media page. The profile
 * comes with the package and cannot be changed in the console; this only labels it.
 */

const LABELS = {
  hostFailover: { live: 'Another machine takes over at once', reload_snapshot: 'Reload the last snapshot', reload_save: 'Reload the last save' },
  safetyPauseBehavior: {
    ghost_in_place: 'Avatar stays as a ghost',
    teleport_safe_zone: 'Avatar moves to a safe zone',
    auto_follow_squad: 'Avatar follows the group',
    pause_entire_group: 'The whole group pauses',
  },
  rejoinSpawnPolicy: {
    squad_proximity: 'Next to the group',
    last_checkpoint: 'At the last checkpoint',
    spectate_until_next_stage: 'Watches until the next stage',
  },
  leaveScaling: { dynamic_adjust: 'Difficulty adjusts', bot_fill: 'A bot fills the place', no_change: 'No change' },
  roundMode: { continuous: 'Continuous', rounds: 'Rounds' },
  saveScope: { group_and_player: 'Group and Player saves', player_only: 'Player saves only', none: 'No saves' },
}

const label = (field, value) => LABELS[field]?.[value] || (value == null ? null : String(value))
const yesNo = (value) => (value ? 'Yes' : 'No')
const seconds = (value) => (value == null ? null : `${value} s`)

/** True when the title is played by more than one Player at a time. */
export function isMultiplayer(media) {
  const max = Number(media?.playerRange?.max ?? media?.maxPlayers ?? 1)
  return max > 1
}

/** The profile as `{ label, value }` rows; empty when the title has no profile. */
export function multiplayerProfileRows(profile) {
  if (!profile || typeof profile !== 'object') return []
  const rows = [
    { label: 'If the host machine stops', value: label('hostFailover', profile.hostFailover) },
    { label: 'Snapshot every', value: profile.hostFailover === 'live' ? null : seconds(profile.snapshotIntervalSec) },
    { label: 'When a Player is paused for safety', value: label('safetyPauseBehavior', profile.safetyPauseBehavior) },
    { label: 'Rejoin within', value: seconds(profile.rejoinWindowSec) },
    { label: 'A Player who rejoins starts', value: label('rejoinSpawnPolicy', profile.rejoinSpawnPolicy) },
    { label: 'Late join', value: yesNo(profile.allowLateJoin) },
    { label: 'Replace a Player', value: yesNo(profile.allowReplacement) },
    { label: 'When a Player leaves', value: label('leaveScaling', profile.leaveScaling) },
    { label: 'Play', value: label('roundMode', profile.roundMode) },
    { label: 'Saved progress', value: label('saveScope', profile.saveScope) },
    { label: 'Group save slots', value: profile.saveScope === 'group_and_player' ? String(profile.groupCampaignSlots ?? 3) : null },
    { label: 'Autosave every', value: profile.saveScope === 'none' ? null : seconds(profile.autosaveIntervalSec) },
  ]
  const extensions = Object.keys(profile.extensions || {})
  if (extensions.length) rows.push({ label: 'Title extensions', value: extensions.join(', ') })
  return rows.filter((row) => row.value != null && row.value !== '')
}
