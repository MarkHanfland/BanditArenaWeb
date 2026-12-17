import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import {
  createUser,
  getOperatorMe,
  getUser,
  listUserSessions,
  listReservations,
  listUsers,
  listVenues,
  updateEnrollmentState,
} from '../../api/cloud'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import { isCloudDeployment } from '../../config/runtime'
import { SESSION_PHASE, usePlayerSession } from '../../session/PlayerSessionContext'
import { requestSessionHistoryForUser } from '../../nav/sessionHistoryNav'
import { useVenue } from '../../session/VenueContext'

const ENROLLMENT_ACTIONS = {
  pending: [
    { next: 'active', label: 'Activate' },
    { next: 'revoked', label: 'Revoke' },
  ],
  active: [
    { next: 'suspended', label: 'Suspend' },
    { next: 'revoked', label: 'Revoke' },
  ],
  suspended: [
    { next: 'active', label: 'Activate' },
    { next: 'revoked', label: 'Revoke' },
  ],
  revoked: [],
}

function enrollmentChipColor(state) {
  if (state === 'active') return 'success'
  if (state === 'pending') return 'warning'
  if (state === 'revoked') return 'error'
  return 'default'
}

export default function UsersPage() {
  const { user: signedIn } = useAuth()
  const venueCtx = useVenue()
  const venueId = venueCtx?.venueId || ''
  const homeMode = venueCtx?.venue?.policyProfile === 'home' || venueCtx?.venue?.siteKind === 'home'
  // Session history and enrollment changes need a venue admin; Front Desk enrolls and checks in.
  const venueAdmin = cloudCapabilities(signedIn).venueAdmin
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [operator, setOperator] = useState(null)
  const [venues, setVenues] = useState([])
  const [users, setUsers] = useState([])
  const [pendingStartIds, setPendingStartIds] = useState(() => new Set())
  const [selectedUser, setSelectedUser] = useState(null)
  const [sessions, setSessions] = useState([])
  const [addOpen, setAddOpen] = useState(false)
  const [newUser, setNewUser] = useState({ name: '', email: '' })
  const [ageAttested, setAgeAttested] = useState(false)
  const [actionMessage, setActionMessage] = useState('')
  const [busyUserId, setBusyUserId] = useState('')
  const onDevice = !isCloudDeployment()
  const { startForPlayer, selectedMediaId, sessionActive, phase } = usePlayerSession()
  const startBlockedByActiveSession =
    sessionActive || phase === SESSION_PHASE.pending || phase === SESSION_PHASE.active

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    const [operatorRes, usersRes, venuesRes, reservationsRes] = await Promise.all([
      getOperatorMe(),
      listUsers(),
      listVenues(),
      listReservations(),
    ])
    if (operatorRes.error || usersRes.error) {
      setError(operatorRes.error || usersRes.error)
    } else {
      setOperator(operatorRes.data?.operator)
      const allUsers = usersRes.data?.users || []
      // Household / enrollment desk is scoped to the selected venue.
      const atVenue = venueId
        ? allUsers.filter((person) => !person.venueId || person.venueId === venueId)
        : allUsers
      setUsers(atVenue)
      setVenues(venuesRes.data?.venues || [])
      const waiting = new Set(
        (reservationsRes.data?.reservations || [])
          .filter((slot) => (
            slot.status === 'booked'
            && slot.userId
            && (!venueId || !slot.venueId || slot.venueId === venueId)
          ))
          .map((slot) => slot.userId),
      )
      setPendingStartIds(waiting)
    }
    setLoading(false)
  }, [venueId])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const openUserDetail = async (userId) => {
    setActionMessage('')
    const { data, error: apiError } = await getUser(userId)
    if (apiError) {
      setActionMessage(apiError)
      return
    }
    setSelectedUser(data?.user)
    if (!venueAdmin) return
    const sessionsRes = await listUserSessions(userId)
    setSessions(sessionsRes.data?.sessions || [])
  }

  const handleAddUser = async () => {
    setActionMessage('')
    const { data, error: apiError } = await createUser({
      ...newUser,
      ageAttested,
      ...(venueId ? { venueId } : {}),
    })
    if (apiError) {
      setActionMessage(apiError)
      return
    }
    setAddOpen(false)
    setNewUser({ name: '', email: '' })
    setAgeAttested(false)
    setActionMessage(`Created ${data?.user?.name}`)
    await loadUsers()
  }

  const handleEnrollment = async (user, nextState) => {
    if (nextState === 'revoked') {
      const confirmed = window.confirm(`Revoke enrollment for ${user.name}? This cannot be undone.`)
      if (!confirmed) {
        return
      }
    }
    setActionMessage('')
    setBusyUserId(user.userId)
    const { data, error: apiError } = await updateEnrollmentState(user.userId, {
      enrollmentState: nextState,
    })
    setBusyUserId('')
    if (apiError) {
      setActionMessage(apiError)
      return
    }
    const toState = data?.user?.enrollmentState || nextState
    setActionMessage(`${user.name} is now ${toState}`)
    await loadUsers()
    if (selectedUser?.userId === user.userId) {
      setSelectedUser(data?.user || { ...selectedUser, enrollmentState: toState })
    }
  }

  const handleStartSession = async (userId) => {
    setActionMessage('')
    if (startBlockedByActiveSession) {
      setActionMessage('Start Session is disabled while a Player session is already active.')
      return
    }
    const user = users.find((entry) => entry.userId === userId)
    if (!pendingStartIds.has(userId)) {
      setActionMessage('Start Session is available when this player has a booking waiting to start.')
      return
    }
    if (user && user.enrollmentState !== 'active') {
      setActionMessage('Session blocked: enrollment not active')
      return
    }
    if (onDevice) {
      if (!selectedMediaId) {
        setActionMessage('Select a media title in the header before starting a device session.')
        return
      }
      const started = await startForPlayer({
        userId,
        displayName: user?.name || userId,
        ageAttested: Boolean(user?.ageAttested),
        mediaId: selectedMediaId,
        user,
        cloudReachable: true,
      })
      if (started && started.ok === false) {
        setActionMessage(started.message)
        return
      }
      if (!started) {
        setActionMessage('Device session start failed. Use the header Player Start after selecting an enrolled Player.')
        return
      }
      setActionMessage(`Device session started for ${user?.name || userId}`)
      return
    }
    // FR-SW-AUTH-010: session records are written by the device only. Away from the
    // treadmill the console cannot start or record a session.
    setActionMessage('Start the session at the treadmill. The device records it in Session History.')
  }

  return (
    <PageScaffold
      title={homeMode ? 'Household Players' : 'Enrollment / Check-In'}
      category="Operations"
      description={homeMode
        ? 'Family profiles and guardian consent for this household. Sessions are started at the treadmill.'
        : (onDevice
          ? 'Enroll Player accounts here. Start a run from the header: pick a Player and Start. Age 8+ is attested when the account is created.'
          : 'Enrollment state and safety profiles for Player accounts. Sessions are started at the treadmill.')}
    >
      {operator && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Operator: {operator.name}
          {venueCtx?.venue
            ? ` · ${homeMode ? 'Household' : 'Venue'}: ${venueCtx.venue.name || venueId}`
            : (venues.length > 0
              ? ` · Venues: ${venues.map((v) => v.name || v.venueId).join(', ')}`
              : '')}
        </Typography>
      )}
      {loading && <CircularProgress size={24} />}
      {error && <Alert severity="error">{error}</Alert>}
      {actionMessage && <Alert severity="info" sx={{ mb: 2 }} data-testid="enrollment-message">{actionMessage}</Alert>}
      {!loading && !error && (
        <Stack spacing={2}>
          <Box>
            <Button variant="contained" onClick={() => setAddOpen(true)} data-testid="add-user">
              {homeMode ? 'Add Household Player' : 'Add User'}
            </Button>
          </Box>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Enrollment</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.userId} hover>
                  <TableCell>{user.name}</TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={user.enrollmentState}
                      color={enrollmentChipColor(user.enrollmentState)}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Button size="small" onClick={() => openUserDetail(user.userId)} data-testid={`user-details-${user.userId}`}>User Details</Button>
                    {venueAdmin ? (
                      <Button
                        size="small"
                        onClick={() => requestSessionHistoryForUser(user.userId)}
                        data-testid={`session-history-${user.userId}`}
                      >
                        Session history
                      </Button>
                    ) : null}
                    {(venueAdmin ? ENROLLMENT_ACTIONS[user.enrollmentState] || [] : []).map((action) => (
                      <Button
                        key={action.next}
                        size="small"
                        color={action.next === 'revoked' ? 'error' : 'primary'}
                        disabled={busyUserId === user.userId}
                        onClick={() => handleEnrollment(user, action.next)}
                        data-testid={`${action.next === 'active' ? 'activate' : action.next === 'suspended' ? 'suspend' : 'revoke'}-${user.userId}`}
                      >
                        {action.label}
                      </Button>
                    ))}
                    <Button
                      size="small"
                      variant="contained"
                      disabled={
                        startBlockedByActiveSession
                        || user.enrollmentState !== 'active'
                        || !pendingStartIds.has(user.userId)
                      }
                      title={pendingStartIds.has(user.userId)
                        ? 'Start the booked session'
                        : 'Start Session is available when this player has a booking waiting to start.'}
                      onClick={() => handleStartSession(user.userId)}
                      data-testid={`start-session-${user.userId}`}
                    >
                      Start Session
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Stack>
      )}

      <Dialog open={Boolean(selectedUser)} onClose={() => setSelectedUser(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{selectedUser?.name}</DialogTitle>
        <DialogContent>
          <Stack spacing={1} sx={{ pt: 1 }}>
            <Typography variant="body2">Enrollment: {selectedUser?.enrollmentState}</Typography>
            <Typography variant="body2">
              Safety: {selectedUser?.safetyProfile?.heightCm} cm, {selectedUser?.safetyProfile?.weightKg} kg
            </Typography>
            {venueAdmin ? (
              <>
                <Typography variant="subtitle2" sx={{ pt: 1 }}>Session history ({sessions.length})</Typography>
                {sessions.map((s) => (
                  <Typography key={s.sessionId} variant="body2" color="text.secondary">
                    {s.sessionId} · {s.status} · {s.duration || 0}s
                  </Typography>
                ))}
                <Button
                  size="small"
                  sx={{ alignSelf: 'flex-start' }}
                  onClick={() => {
                    const userId = selectedUser?.userId
                    setSelectedUser(null)
                    requestSessionHistoryForUser(userId)
                  }}
                  data-testid="user-detail-open-session-history"
                >
                  Open Session History
                </Button>
              </>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedUser(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{homeMode ? 'Add Household Player' : 'Add User'}</DialogTitle>
        <DialogContent>
          {/*
            Keep browser autofill off: Media's content-package object keys were
            leaking into this Name field as unrelated suggestions/tooltips.
          */}
          <Box
            component="form"
            autoComplete="off"
            onSubmit={(event) => {
              event.preventDefault()
              if (newUser.name.trim() && ageAttested) handleAddUser()
            }}
          >
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField
                label="Name"
                fullWidth
                name="household-player-name"
                autoComplete="off"
                value={newUser.name}
                onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                inputProps={{ 'data-testid': 'add-user-name', autoComplete: 'off' }}
              />
              <TextField
                label="Email"
                fullWidth
                name="household-player-email"
                autoComplete="off"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                inputProps={{ 'data-testid': 'add-user-email', autoComplete: 'off' }}
              />
              <FormControlLabel
                control={
                  <Checkbox
                    checked={ageAttested}
                    onChange={(e) => setAgeAttested(e.target.checked)}
                    inputProps={{ 'data-testid': 'add-user-age' }}
                  />
                }
                label="Player is age 8 or older"
              />
            </Stack>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleAddUser}
            disabled={!newUser.name.trim() || !ageAttested}
            data-testid="add-user-submit"
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>
    </PageScaffold>
  )
}
