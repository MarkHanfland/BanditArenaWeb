import React, { useState, useEffect } from 'react'
import {
  Card,
  CardContent,
  Typography,
  Stack,
  Box,
  Chip,
  Alert,
  CircularProgress,
  IconButton,
  Tooltip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import StopIcon from '@mui/icons-material/Stop'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ErrorIcon from '@mui/icons-material/Error'
import RefreshIcon from '@mui/icons-material/Refresh'
import CameraAltIcon from '@mui/icons-material/CameraAlt'
import PersonIcon from '@mui/icons-material/Person'
import DirectionsRunIcon from '@mui/icons-material/DirectionsRun'
import MemoryIcon from '@mui/icons-material/Memory'
import ExploreIcon from '@mui/icons-material/Explore'
import SpeedIcon from '@mui/icons-material/Speed'
import DeviceHubIcon from '@mui/icons-material/DeviceHub'
import ShieldIcon from '@mui/icons-material/Shield'
import SettingsIcon from '@mui/icons-material/Settings'
import AccessibilityNewIcon from '@mui/icons-material/AccessibilityNew'
import { getServicesStatus, restartService, stopService, startService } from '../services/api'
import { commandLabel, serviceActions, serviceLabel, stopNeedsConfirm } from '../../venueDashboard'

const MAX_CONSECUTIVE_FAILURES = 5

const SERVICE_DESCRIPTIONS = {
  'Kinect Camera': 'Publishes depth frames for rider tracking and safety sensing.',
  UserController: 'Tracks rider pose, motion, and center-of-tread position.',
  PoseController: 'Recognizes pause, stop, and restart gesture poses.',
  TreadmillController: 'Drives belt speed and motion commands for the tread.',
  StepperMotorController: 'Controls tread steering and directional stepper motion.',
  VescDriver: 'Interfaces with the motor controller firmware and bus telemetry.',
  ActuatorController: 'Controls tilt and barrier actuators for deck positioning.',
  SafetyController: 'Enforces hardware safety gates and the E-stop latch.',
  MotorSimulator: 'Simulates motor behavior for local development and tests.',
  UserSimulator: 'Simulates rider tracking input for local development and tests.',
  CameraSimulator: 'Simulates the Player skeleton so a machine runs without a camera.',
}

function ServicesTab({ live }) {
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionLoading, setActionLoading] = useState({})
  const [apiConnected, setApiConnected] = useState(true)
  const [consecutiveFailures, setConsecutiveFailures] = useState(0)
  const [confirmAction, setConfirmAction] = useState(null)
  // Kept apart from the polling error, which clears on every successful read.
  const [actionNote, setActionNote] = useState(null)

  const fetchServicesStatus = async () => {
    const { data, error } = await getServicesStatus()
    if (error) {
      setConsecutiveFailures(prev => {
        const newCount = prev + 1
        if (newCount >= MAX_CONSECUTIVE_FAILURES) {
          setApiConnected(false)
          setError(error)
        }
        return newCount
      })
    } else {
      // Sort services by startupSequence
      const sortedServices = (data.services || []).sort((a, b) => 
        (a.startupSequence || 999) - (b.startupSequence || 999)
      )
      setServices(sortedServices)
      setError(null)
      setConsecutiveFailures(0)
      setApiConnected(true)
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchServicesStatus()
    const interval = setInterval(fetchServicesStatus, 2000) // Update every 2 seconds
    return () => clearInterval(interval)
  }, [])

  const runAction = async (serviceName, action) => {
    const call = { restart: restartService, stop: stopService, start: startService }[action]
    const name = { restart: 'Restart', stop: 'Stop', start: 'Start' }[action]
    setActionLoading((current) => ({ ...current, [serviceName]: action }))
    setActionNote(null)
    const { error: failed } = await call(serviceName)
    setActionNote(failed
      ? { severity: 'error', text: `Failed to ${action} ${serviceName}: ${failed}` }
      : { severity: 'info', text: `${name} sent for ${serviceName}` })
    setActionLoading((current) => ({ ...current, [serviceName]: null }))
    await fetchServicesStatus()
  }

  const getHealthColor = (secondsSinceHeartbeat) => {
    if (typeof secondsSinceHeartbeat !== 'number') return 'default'
    if (secondsSinceHeartbeat < 3) return 'success'
    if (secondsSinceHeartbeat < 10) return 'warning'
    return 'error'
  }

  const getHealthIcon = (secondsSinceHeartbeat) => {
    if (typeof secondsSinceHeartbeat !== 'number' || secondsSinceHeartbeat < 3) return <CheckCircleIcon />
    return <ErrorIcon />
  }

  const machine = live?.machine && typeof live.machine === 'object' ? live.machine : {}
  const sessionActive = machine.playerSession?.active === true || machine.sessionActive === true
  const linkDown = machine.linkUp === false
  const commands = Array.isArray(live?.commands) ? live.commands : []
  const operating = sessionActive || machine.treadmillState === 'OPERATING'

  const actionGuardMessage = (serviceName) => {
    if (serviceName === 'SafetyController') {
      return 'Cannot stop SafetyController while session is OPERATING.'
    }
    if (serviceName === 'TreadmillController') {
      return 'Cannot stop TreadmillController while session is OPERATING.'
    }
    return `Cannot restart or stop ${serviceName} while session is OPERATING.`
  }

  const isProtectedDuringSession = (service) => {
    if (!operating) return false
    return service?.safetyCritical === true || ['SafetyController', 'TreadmillController'].includes(service?.serviceName)
  }

  const requestAction = (service, action) => {
    if (isProtectedDuringSession(service) && (action === 'restart' || action === 'stop')) {
      setConfirmAction({
        title: 'Protected During Live Session',
        message: actionGuardMessage(service.serviceName),
      })
      return
    }
    if (action === 'stop' && stopNeedsConfirm(service)) {
      setConfirmAction({
        title: `Stop ${service.serviceName}?`,
        message: `${service.serviceName} is safety-critical. Stopping it takes the machine out of supervised operation. `
          + 'Confirm only if nobody is on the machine and you intend to take it out of service.',
        stopService: service.serviceName,
      })
      return
    }
    runAction(service.serviceName, action)
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="300px">
        <CircularProgress />
      </Box>
    )
  }

  if (!apiConnected) {
    return (
      <Box display="flex" flexDirection="column" justifyContent="center" alignItems="center" minHeight="300px" gap={2}>
        <Alert severity="error" sx={{ maxWidth: 500 }}>
          <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
            Connection Lost
          </Typography>
          <Typography variant="body2">
            Unable to connect to Bandit Arena API. Please ensure the bandit_arena service is running.
          </Typography>
        </Alert>
        <Button 
          variant="contained" 
          onClick={() => {
            setConsecutiveFailures(0)
            setApiConnected(true)
            fetchServicesStatus()
          }} 
          startIcon={<RefreshIcon />}
        >
          Retry Connection
        </Button>
      </Box>
    )
  }

  return (
    <Box data-testid="machine-services" sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pt: 1 }}>
    <Stack spacing={2}>
      {error && (
        <Box>
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        </Box>
      )}

      {actionNote && (
        <Box>
          <Alert severity={actionNote.severity} onClose={() => setActionNote(null)} data-testid="machine-service-note">
            {actionNote.text}
          </Alert>
        </Box>
      )}

      <Box>
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Service Health
            </Typography>
            <Box sx={{ display: 'flex', gap: 2, mt: 2, flexWrap: 'wrap' }}>
              {services.map((service) => (
                <Chip
                  key={service.serviceName}
                  icon={service.failed ? <ErrorIcon /> : service.running ? getHealthIcon(service.secondsSinceLastHeartbeat) : undefined}
                  label={typeof service.secondsSinceLastHeartbeat === 'number'
                    ? `${service.serviceName} (${service.secondsSinceLastHeartbeat}s)`
                    : service.serviceName}
                  color={service.failed ? 'error' : getHealthColor(service.secondsSinceLastHeartbeat)}
                  variant={service.running ? 'filled' : 'outlined'}
                />
              ))}
            </Box>
          </CardContent>
        </Card>
      </Box>

      <Box>
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell align="center" sx={{ width: '60px', display: { xs: 'none', xl: 'table-cell' } }}>Order</TableCell>
                <TableCell>Service Name</TableCell>
                <TableCell sx={{ display: { xs: 'none', xl: 'table-cell' } }}>Description</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Restart Count</TableCell>
                <TableCell align="right">Last Heartbeat</TableCell>
                <TableCell align="center">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {services.map((service) => (
                <TableRow key={service.serviceName} data-testid={`machine-service-${service.serviceName}`}>
                  <TableCell align="center" sx={{ display: { xs: 'none', xl: 'table-cell' } }}>
                    <Typography variant="body2" fontWeight="medium" color="text.secondary">
                      {service.startupSequence || '-'}
                    </Typography>
                  </TableCell>
                  <TableCell component="th" scope="row">
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      {(() => {
                        switch (service.serviceName) {
                          case 'Kinect Camera':
                            return <CameraAltIcon sx={{ color: '#ffffff', fontSize: 24 }} />
                          case 'UserController':
                            return <PersonIcon sx={{ color: '#ffffff', fontSize: 24 }} />
                          case 'PoseController':
                            return <DirectionsRunIcon sx={{ color: '#ffffff', fontSize: 24 }} />
                          case 'TreadmillController':
                            return <MemoryIcon sx={{ color: '#ffffff', fontSize: 24 }} />
                          case 'StepperMotorController':
                            return <ExploreIcon sx={{ color: '#ffffff', fontSize: 24 }} />
                          case 'VescDriver':
                            return <SpeedIcon sx={{ color: '#ffffff', fontSize: 24 }} />
                          case 'ActuatorController':
                            return <DeviceHubIcon sx={{ color: '#ffffff', fontSize: 24 }} />
                          case 'SafetyController':
                            return <ShieldIcon sx={{ color: '#ffffff', fontSize: 24 }} />
                          case 'MotorSimulator':
                            return <SettingsIcon sx={{ color: '#ffffff', fontSize: 24 }} />
                          case 'UserSimulator':
                            return <AccessibilityNewIcon sx={{ color: '#ffffff', fontSize: 24 }} />
                          default:
                            return null
                        }
                      })()}
                      <Typography variant="body1" fontWeight="bold">
                        {service.serviceName}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', xl: 'table-cell' } }}>
                    <Typography variant="body2" color="text.secondary">
                      {service.description || SERVICE_DESCRIPTIONS[service.serviceName] || 'N/A'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Chip
                        label={serviceLabel(service)}
                        color={service.failed ? 'error' : (service.running ? 'success' : 'default')}
                        size="small"
                        sx={{ '& .MuiChip-label::first-letter': { textTransform: 'uppercase' } }}
                      />
                      {service.safetyCritical && (
                        <Chip label="Safety-critical" color="warning" variant="outlined" size="small" />
                      )}
                      {service.enabled && (
                        <Chip
                          label="Enabled"
                          color="info"
                          sx={{ display: { xs: 'none', lg: 'inline-flex' } }}
                          size="small"
                        />
                      )}
                    </Box>
                  </TableCell>
                  <TableCell align="right">
                    {service.restartCount ?? 0}
                  </TableCell>
                  <TableCell align="right">
                    <Chip
                      label={typeof service.secondsSinceLastHeartbeat === 'number'
                        ? `${service.secondsSinceLastHeartbeat}s ago`
                        : 'No heartbeat'}
                      color={getHealthColor(service.secondsSinceLastHeartbeat)}
                      size="small"
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Box sx={{ display: 'flex', justifyContent: 'center', gap: 1 }}>
                      {service.running ? (
                        <>
                          <Tooltip title={isProtectedDuringSession(service) ? actionGuardMessage(service.serviceName) : 'Restart Service'}>
                            <span>
                              <IconButton
                                color="warning"
                                size="small"
                                onClick={() => requestAction(service, 'restart')}
                                aria-label={`Restart ${service.serviceName}`}
                                data-testid={`machine-service-restart-${service.serviceName}`}
                                disabled={linkDown || Boolean(actionLoading[service.serviceName])}
                              >
                                {actionLoading[service.serviceName] === 'restart' ? (
                                  <CircularProgress size={20} />
                                ) : (
                                  <RestartAltIcon />
                                )}
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title={isProtectedDuringSession(service) ? actionGuardMessage(service.serviceName) : 'Stop Service'}>
                            <span>
                              <IconButton
                                color="error"
                                size="small"
                                onClick={() => requestAction(service, 'stop')}
                                aria-label={`Stop ${service.serviceName}`}
                                data-testid={`machine-service-stop-${service.serviceName}`}
                                disabled={linkDown || Boolean(actionLoading[service.serviceName])}
                              >
                                {actionLoading[service.serviceName] === 'stop' ? (
                                  <CircularProgress size={20} />
                                ) : (
                                  <StopIcon />
                                )}
                              </IconButton>
                            </span>
                          </Tooltip>
                        </>
                      ) : serviceActions(service).length === 0 ? null : (
                        <Tooltip title="Start Service">
                          <span>
                          <IconButton
                            color="success"
                            size="small"
                            onClick={() => requestAction(service, 'start')}
                                aria-label={`Start ${service.serviceName}`}
                                data-testid={`machine-service-start-${service.serviceName}`}
                            disabled={linkDown || Boolean(actionLoading[service.serviceName])}
                          >
                            {actionLoading[service.serviceName] === 'start' ? (
                              <CircularProgress size={20} />
                            ) : (
                              <PlayArrowIcon />
                            )}
                          </IconButton>
                          </span>
                        </Tooltip>
                      )}
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>

      <Box>
        <Card>
          <CardContent data-testid="machine-commands">
            <Typography variant="h6" gutterBottom>
              Recent Commands
            </Typography>
            {commands.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No remote commands yet.</Typography>
            ) : commands.map((command) => {
              const label = commandLabel(command)
              return (
                <Box
                  key={command.commandId}
                  data-testid={`machine-command-${command.commandId}`}
                  sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.5 }}
                >
                  <Chip size="small" variant="outlined" color={label.color} label={command.status || 'queued'} />
                  <Typography variant="body2">
                    {Number.isFinite(Date.parse(command.requestedAt || '')) ? `${new Date(command.requestedAt).toLocaleTimeString()} · ` : ''}
                    {label.text}
                  </Typography>
                </Box>
              )
            })}
          </CardContent>
        </Card>
      </Box>
      <Dialog open={Boolean(confirmAction)} onClose={() => setConfirmAction(null)}>
        <DialogTitle>{confirmAction?.title || 'Service action blocked'}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirmAction?.message || 'This action is blocked while a session is operating.'}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmAction(null)} autoFocus>{confirmAction?.stopService ? 'Cancel' : 'Close'}</Button>
          {confirmAction?.stopService ? (
            <Button
              color="error"
              variant="contained"
              data-testid="service-stop-confirm"
              onClick={() => {
                const name = confirmAction.stopService
                setConfirmAction(null)
                runAction(name, 'stop')
              }}
            >
              Stop {confirmAction.stopService}
            </Button>
          ) : null}
        </DialogActions>
      </Dialog>
    </Stack>
    </Box>
  )
}

export default ServicesTab
