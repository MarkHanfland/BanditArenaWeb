import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert } from '@mui/material'
import { stopAllDispatchMachines } from '../api/cloud'
import { askMachine, waitForAnswer } from './machineStart'

const DONE_MS = 8000
const FLEET = 'every-machine'

const list = (items) => items.map((item) => item.displayName).join(', ')

/** What the machines did with Stop All. `answers` is in the order of `commands`. */
export function stopAllNote({ commands = [], refused = [] }, answers) {
  const silent = commands.filter((_, index) => answers[index]?.status !== 'applied')
  const missing = [...silent, ...refused]
  const stopped = commands.length - silent.length
  const done = stopped ? `${stopped} machine${stopped === 1 ? '' : 's'} stopped.` : ''
  if (!missing.length) return { severity: 'success', text: done }
  return { severity: 'error', text: `${done} Not confirmed: ${list(missing)}. Go to ${missing.length === 1 ? 'it' : 'them'} now and use the stop button.`.trim() }
}

/**
 * Commands from a dashboard to its machines (FR-SW-UI-018). Each machine keeps one note: first that the
 * command was sent, then what the machine did. Waiting never blocks the page, so another machine can be
 * stopped meanwhile.
 */
export function useMachineCommands(venueId, onChanged) {
  const [notes, setNotes] = useState([])
  const [pending, setPending] = useState([])
  const changed = useRef(onChanged)
  changed.current = onChanged
  const turn = useRef(0)
  const latest = useRef({})

  const clear = useCallback((key) => setNotes((all) => all.filter((note) => note.key !== key)), [])
  const say = useCallback((key, note) => {
    const id = ++turn.current
    latest.current[key] = id
    setNotes((all) => [...all.filter((item) => item.key !== key), { ...note, key, id }])
    if (note.severity === 'success') {
      setTimeout(() => setNotes((all) => all.filter((item) => item.id !== id)), DONE_MS)
    }
    return id
  }, [])

  // Another venue's answers do not belong on this screen.
  useEffect(() => {
    setNotes([])
    setPending([])
  }, [venueId])

  const ask = useCallback(async (instanceId, payload, names = {}) => {
    setPending((all) => [...all, instanceId])
    const free = () => setPending((all) => {
      const at = all.indexOf(instanceId)
      return all.filter((_, index) => index !== at)
    })
    const result = await askMachine(venueId, instanceId, payload, names)
    if (result.error) {
      free()
      say(instanceId, { severity: 'error', text: result.error })
      return { ok: false, answered: Promise.resolve(false) }
    }
    const id = say(instanceId, result.note)
    changed.current?.()
    const answered = result.answered.then((note) => {
      free()
      const ok = note.severity === 'success'
      // A newer command to this machine keeps its note. One that went wrong is still shown beside it.
      const newer = latest.current[instanceId] !== id
      if (!newer || !ok) say(newer ? `${instanceId}-${id}` : instanceId, note)
      changed.current?.()
      return ok
    })
    return { ok: true, answered }
  }, [venueId, say])

  const stopAll = useCallback(async () => {
    const result = await stopAllDispatchMachines(venueId)
    if (result.error) {
      say(FLEET, { severity: 'error', text: result.error })
      changed.current?.()
      return result
    }
    const { commands = [], refused = [], message } = result.data
    say(FLEET, { severity: refused.length ? 'error' : 'info', text: message })
    changed.current?.()
    if (commands.length) {
      Promise.all(commands.map((item) => waitForAnswer(venueId, item.instanceId, { commandId: item.commandId, status: 'queued' })))
        .then((answers) => {
          say(FLEET, stopAllNote({ commands, refused }, answers))
          changed.current?.()
        })
    }
    return result
  }, [venueId, say])

  return { notes, pending, ask, stopAll, say, clear }
}

export function MachineNotes({ notes, onClose, testId }) {
  return notes.map((note) => (
    <Alert key={note.key} severity={note.severity} data-testid={testId} onClose={() => onClose(note.key)}>{note.text}</Alert>
  ))
}
