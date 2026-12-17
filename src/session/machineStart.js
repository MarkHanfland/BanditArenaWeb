import { getMachineCommand, sendMachineCommand } from '../api/cloud'

const CHECK_MS = 1500
// A machine answers on its next ping. A start also waits until the machine can see the Player.
const WAIT_MS = 60_000
const START_WAIT_MS = 90_000
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

const who = (names) => names.playerName || 'the Player'
const where = (names) => names.machineName || 'the machine'

/** What staff read for each command: while it waits, once it is done, and when the machine refuses it. */
const TALK = {
  'safety-stop': {
    sent: (n) => `Safety stop sent to ${where(n)}. Waiting for it to confirm…`,
    done: (n) => `${where(n)} is stopped.`,
    refused: 'did not stop',
    silent: (n) => `${where(n)} has not confirmed the stop. Go to it now and use its stop button.`,
  },
  'safety-start': {
    sent: (n) => `Safety start sent to ${where(n)}. Waiting for it to confirm…`,
    done: (n) => `The stop on ${where(n)} is released.`,
    refused: 'did not release the stop',
  },
  'session-start': {
    sent: (n) => `Asking ${where(n)} to start…`,
    done: (n) => `Session started for ${who(n)} on ${where(n)}`,
    refused: 'did not start',
  },
  'session-end': {
    sent: (n) => `Asking ${where(n)} to end the session…`,
    done: (n) => `The session on ${where(n)} has ended.`,
    refused: 'did not end the session',
  },
  'session-pause': {
    sent: (n) => `Asking ${where(n)} to pause…`,
    done: (n) => `${where(n)} is paused.`,
    refused: 'did not pause',
  },
  'session-resume': {
    sent: (n) => `Asking ${where(n)} to resume…`,
    done: (n) => `${where(n)} is running again.`,
    refused: 'did not resume',
  },
  'session-title': {
    sent: (n) => `Asking ${where(n)} to switch to ${n.titleName || 'the new title'}…`,
    done: (n) => `${where(n)} switched to ${n.titleName || 'the new title'}.`,
    refused: 'did not switch the title',
  },
}

/** The note for a command that has gone to the machine. */
export const sentNote = (type, names = {}) => ({ severity: 'info', text: TALK[type].sent(names) })

/** The note for the machine's answer, or for the lack of one. A stop nobody confirmed is an error. */
export function answerNote(type, command, names = {}) {
  const talk = TALK[type]
  if (command?.status === 'applied') return { severity: 'success', text: talk.done(names) }
  if (command?.status === 'refused') {
    return { severity: 'error', text: `${where(names)} ${talk.refused}: ${command.detail || 'it gave no reason'}` }
  }
  if (talk.silent) return { severity: 'error', text: talk.silent(names) }
  return { severity: 'warning', text: `${where(names)} has not answered. Check its screen before you try again.` }
}

/** Read a sent command until the machine answers, or until it has had long enough. */
export async function waitForAnswer(venueId, instanceId, sent, options = {}) {
  const { read = getMachineCommand, wait = pause, waitMs = sent.type === 'session-start' ? START_WAIT_MS : WAIT_MS } = options
  let command = sent
  for (let waited = 0; command.status === 'queued' && waited < waitMs; waited += CHECK_MS) {
    await wait(CHECK_MS)
    const result = await read(venueId, instanceId, command.commandId)
    if (result.data?.command) command = result.data.command
  }
  return command
}

/**
 * Send one command. Returns { error } when the cloud refuses it, or { note, answered }: the note to show
 * now, and a promise of the note for what the machine did with it.
 */
export async function askMachine(venueId, instanceId, payload, names = {}, options = {}) {
  const { send = sendMachineCommand } = options
  const sent = await send(venueId, instanceId, payload)
  if (sent.error) return { error: sent.error }
  const answered = waitForAnswer(venueId, instanceId, sent.data.command, options)
    .then((command) => answerNote(payload.type, command, names))
  return { note: sentNote(payload.type, names), answered }
}

/**
 * Ask a machine to start a checked-in Player, and wait for its answer. The machine decides: it runs its
 * safety gate and the live check first. Returns { ok, message }.
 */
export async function startOnMachine({ venueId, instanceId, reservationId, mediaId, ...names }, options = {}) {
  const asked = await askMachine(venueId, instanceId, { type: 'session-start', reservationId, ...(mediaId ? { mediaId } : {}) }, names, options)
  if (asked.error) return { ok: false, message: asked.error }
  const note = await asked.answered
  return { ok: note.severity === 'success', message: note.text }
}
