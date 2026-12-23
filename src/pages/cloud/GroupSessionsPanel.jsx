import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Chip,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { changeGroupRoster, getVenue, listGroupSessions } from '../../api/cloud'
import { lateJoinMachines, memberStatusLabel, replaceableMachines, rosterBody, rosterRefusal } from './groupRoster'

const EMPTY = { action: 'late_join', instanceId: '', userId: '' }

/**
 * G-243 / FR-SW-PLAY-013: the venue's running group sessions. The front desk puts a Player on a
 * free machine (late join) or in place of a member (replace); the title's profile decides which
 * it allows. The new Player gets the usual checks when their machine starts.
 */
export default function GroupSessionsPanel({ venueId, users = [], PlayerField = null, titleName = (id) => id }) {
  const [sessions, setSessions] = useState([])
  const [machines, setMachines] = useState([])
  const [editing, setEditing] = useState(null) // groupSessionId
  const [form, setForm] = useState(EMPTY)
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!venueId) return
    const [s, v] = await Promise.all([listGroupSessions(venueId), getVenue(venueId)])
    setSessions(s.data?.groupSessions || [])
    setMachines(v.data?.venue?.machines || [])
  }, [venueId])

  useEffect(() => {
    load()
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [load])

  if (!sessions.length) return null

  const userName = (id) => users.find((person) => person.userId === id)?.name || id
  const machineName = (id) => machines.find((machine) => machine.instanceId === id)?.displayName || id

  const submit = async (session) => {
    const { body, error } = rosterBody(session, form)
    if (error) {
      setMessage({ severity: 'error', text: error })
      return
    }
    setBusy(true)
    const result = await changeGroupRoster(session.groupSessionId, body)
    setBusy(false)
    if (result.error) {
      setMessage({ severity: 'error', text: rosterRefusal(result) })
      return
    }
    setMessage({
      severity: 'success',
      text: form.action === 'replace'
        ? `${userName(form.userId)} replaces the Player on ${machineName(form.instanceId)}. That machine ends the previous session first.`
        : `${userName(form.userId)} joins on ${machineName(form.instanceId)}.`,
    })
    setEditing(null)
    setForm(EMPTY)
    await load()
  }

  return (
    <Paper sx={{ p: 2, mt: 2 }} data-testid="group-sessions-panel">
      <Typography variant="h6">Group sessions now</Typography>
      {message && <Alert severity={message.severity} onClose={() => setMessage(null)} sx={{ my: 1 }}>{message.text}</Alert>}
      {sessions.map((session) => {
        const choices = form.action === 'replace'
          ? replaceableMachines(session).map((id) => ({ instanceId: id }))
          : lateJoinMachines(session, machines)
        return (
          <Stack key={session.groupSessionId} spacing={1} sx={{ mt: 1.5 }} data-testid={`group-session-${session.groupSessionId}`}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography variant="subtitle1">{titleName(session.mediaId)}</Typography>
              {session.groupPause && <Chip size="small" color="warning" label="Group paused" />}
              {session.joinable === false && <Chip size="small" label="Closed to new Players" />}
            </Stack>
            <Table size="small">
              <TableHead>
                <TableRow><TableCell>Machine</TableCell><TableCell>Player</TableCell><TableCell>Status</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {session.members.map((member) => (
                  <TableRow key={`${member.instanceId}-${member.userId}`}>
                    <TableCell>{machineName(member.instanceId)}{member.instanceId === session.host?.instanceId ? ' (host)' : ''}</TableCell>
                    <TableCell>{userName(member.userId)}</TableCell>
                    <TableCell>{memberStatusLabel(member)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {editing !== session.groupSessionId ? (
              <Button size="small" sx={{ alignSelf: 'flex-start' }} onClick={() => { setEditing(session.groupSessionId); setForm(EMPTY) }}
                data-testid={`group-session-add-${session.groupSessionId}`}>
                Add or replace a Player
              </Button>
            ) : (
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} alignItems={{ md: 'center' }}>
                <TextField select size="small" label="Change" value={form.action} sx={{ minWidth: 150 }}
                  onChange={(e) => setForm({ ...EMPTY, action: e.target.value, userId: form.userId })}>
                  <MenuItem value="late_join">Late join</MenuItem>
                  <MenuItem value="replace">Replace</MenuItem>
                </TextField>
                <TextField select size="small" label="Machine" value={form.instanceId} sx={{ minWidth: 180 }}
                  onChange={(e) => setForm({ ...form, instanceId: e.target.value })} inputProps={{ 'data-testid': 'group-roster-machine' }}>
                  {choices.map((machine) => <MenuItem key={machine.instanceId} value={machine.instanceId}>{machineName(machine.instanceId)}</MenuItem>)}
                </TextField>
                {PlayerField ? (
                  <PlayerField label="Player" users={users} value={form.userId} venueId={venueId}
                    onChange={(userId) => setForm({ ...form, userId })} testId="group-roster-player"
                    exclude={session.members.map((m) => m.userId)} />
                ) : (
                  <TextField select size="small" label="Player" value={form.userId} sx={{ minWidth: 200 }}
                    onChange={(e) => setForm({ ...form, userId: e.target.value })}>
                    {users.map((person) => <MenuItem key={person.userId} value={person.userId}>{person.name || person.userId}</MenuItem>)}
                  </TextField>
                )}
                <Button variant="contained" disabled={busy} onClick={() => submit(session)} data-testid="group-roster-submit">Save</Button>
                <Button onClick={() => setEditing(null)}>Cancel</Button>
              </Stack>
            )}
          </Stack>
        )
      })}
    </Paper>
  )
}
