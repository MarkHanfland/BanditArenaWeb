import React, { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  LinearProgress,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import {
  acknowledgeAlert,
  getAnalyticsSummary,
  getFleetAnalytics,
  getPlayerAnalytics,
  listAlerts,
  listNotifications,
  sendNotification,
} from '../../api/cloud'
import { analyticsFleetComparison } from '../../data/fleetDemoCatalog'
import { useVenue } from '../../session/VenueContext'
import { FIGURE_PERIODS, figuresCsvName, periodRange, venueFigureCards } from './venueFigures'

/** G-235 / FR-SW-SVC-042: the open venue's business figures, each with its definition on hover, and a CSV export. */
function VenueFigures({ venueId, venueName }) {
  const [days, setDays] = useState(30)
  const [figures, setFigures] = useState(null)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const range = useMemo(() => periodRange(days), [days])

  useEffect(() => {
    let live = true
    setFigures(null)
    setError('')
    getAnalyticsSummary({ venueId, ...range }).then((res) => {
      if (!live) return
      if (res.error) setError(res.error)
      else setFigures(res.data)
    })
    return () => { live = false }
  }, [venueId, range])

  const exportCsv = async () => {
    setExporting(true)
    const res = await getAnalyticsSummary({ venueId, ...range, format: 'csv' })
    setExporting(false)
    if (res.error || !res.data?.csv) {
      setError(res.error || 'The export returned no data')
      return
    }
    const url = URL.createObjectURL(new Blob([res.data.csv], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = figuresCsvName(venueId, range.from, range.to)
    link.click()
    URL.revokeObjectURL(url)
  }

  const { cards, titles, titlesDefinition } = venueFigureCards(figures)
  return (
    <Box data-testid="venue-figures">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Typography variant="h6">{venueName || venueId}: venue figures</Typography>
        <Stack direction="row" spacing={1}>
          {FIGURE_PERIODS.map((p) => (
            <Button
              key={p.days} size="small" variant={days === p.days ? 'contained' : 'outlined'}
              onClick={() => setDays(p.days)} data-testid={`venue-figures-period-${p.days}`} sx={{ minHeight: 44 }}
            >
              {p.label}
            </Button>
          ))}
          <Button size="small" onClick={exportCsv} disabled={exporting || !figures} data-testid="venue-figures-csv" sx={{ minHeight: 44 }}>
            Export CSV
          </Button>
        </Stack>
      </Stack>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {!figures && !error ? <CircularProgress size={20} aria-label="Loading venue figures" /> : null}
      {figures ? (
        <>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
            {cards.map((card) => (
              <Tooltip key={card.key} title={card.definition} arrow>
                <Box data-testid={`venue-figure-${card.key}`} tabIndex={0}>
                  <HeroMetric label={card.label} value={card.value} />
                </Box>
              </Tooltip>
            ))}
          </Box>
          <Tooltip title={titlesDefinition} arrow>
            <Typography variant="subtitle2" sx={{ mt: 2 }} tabIndex={0}>Minutes by title</Typography>
          </Tooltip>
          {titles.length ? titles.map((row) => (
            <Typography key={row.mediaId} variant="body2">{row.mediaId}: {row.minutes} min</Typography>
          )) : <Typography variant="body2" color="text.secondary">No sessions in this period.</Typography>}
        </>
      ) : null}
    </Box>
  )
}

function usd(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n || 0)
}

function HeroMetric({ label, value, sub }) {
  return (
    <Box
      sx={{
        flex: 1,
        minWidth: 140,
        p: 2,
        borderRadius: 2,
        background: 'rgba(255,255,255,0.05)',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.65)', letterSpacing: '0.06em' }}>
        {label}
      </Typography>
      <Typography variant="h4" sx={{ color: '#fff', fontWeight: 800, mt: 0.5 }} data-testid={sub}>
        {value}
      </Typography>
    </Box>
  )
}

function FleetCard({ fleet, onOpenFleet }) {
  return (
    <Box
      data-testid={`analytics-fleet-${fleet.fleetId}`}
      sx={{
        p: 2.5,
        borderRadius: 3,
        background: fleet.accent.wash,
        border: '1px solid rgba(255,255,255,0.1)',
        boxShadow: '0 16px 36px rgba(0,0,0,0.3)',
        flex: 1,
        minWidth: 280,
      }}
    >
      <Typography variant="overline" sx={{ color: 'rgba(255,255,255,0.7)' }}>
        {fleet.shortLabel}
      </Typography>
      <Typography variant="h5" sx={{ color: '#fff', fontWeight: 800 }}>
        {fleet.name}
      </Typography>
      <Stack spacing={1.25} sx={{ mt: 2 }}>
        <Stack direction="row" justifyContent="space-between">
          <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.75)' }}>
            Session revenue 30d
          </Typography>
          <Typography sx={{ color: '#fff', fontWeight: 700 }}>{usd(fleet.sessionRevenue30d)}</Typography>
        </Stack>
        <Stack direction="row" justifyContent="space-between">
          <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.75)' }}>
            Contribution margin 30d
          </Typography>
          <Typography sx={{ color: '#fff', fontWeight: 700 }}>
            {usd(fleet.contributionMargin30d)}
          </Typography>
        </Stack>
        <Stack direction="row" justifyContent="space-between">
          <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.75)' }}>
            Devices online
          </Typography>
          <Typography sx={{ color: '#fff', fontWeight: 700 }}>
            {fleet.onlineCount}/{fleet.deviceCount}
          </Typography>
        </Stack>
        <Box>
          <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.65)' }}>
              Avg utilization
            </Typography>
            <Typography variant="caption" sx={{ color: '#fff' }}>
              {fleet.avgUtilizationPct}%
            </Typography>
          </Stack>
          <LinearProgress
            variant="determinate"
            value={fleet.avgUtilizationPct}
            sx={{
              height: 8,
              borderRadius: 4,
              bgcolor: 'rgba(0,0,0,0.35)',
              '& .MuiLinearProgress-bar': { bgcolor: fleet.accent.pin },
            }}
          />
        </Box>
        {fleet.needsAttention > 0 && (
          <Alert
            severity="warning"
            sx={{ py: 0, bgcolor: 'rgba(0,0,0,0.25)', color: '#fff' }}
            action={
              onOpenFleet ? (
                <Button color="inherit" size="small" onClick={() => onOpenFleet(fleet.fleetId)}>
                  Fleet
                </Button>
              ) : null
            }
          >
            {fleet.needsAttention} unit(s) need attention
          </Alert>
        )}
      </Stack>
    </Box>
  )
}

export default function UsagePage() {
  const { user } = useAuth()
  // FR-SW-AUTH-010: analytics and alerts are Fleet Administrator (Domain 11);
  // Account Owner reads notification history; sending stays Cloud Administrator.
  const caps = cloudCapabilities(user)
  const { venueId, venue } = useVenue() || {}
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState(null)
  const [fleet, setFleet] = useState(null)
  const [player, setPlayer] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [notifications, setNotifications] = useState([])
  const [actionMessage, setActionMessage] = useState('')
  const [ackingId, setAckingId] = useState('')
  const [sendingNotif, setSendingNotif] = useState(false)
  const fleets = useMemo(() => analyticsFleetComparison(), [])

  const refreshAlertsAndHistory = async () => {
    const [alertRes, notifRes] = await Promise.all([
      caps.fleetAdmin ? listAlerts({ status: 'open' }) : { data: null },
      caps.accountOwner ? listNotifications({}) : { data: null },
    ])
    if (!alertRes.error) setAlerts(alertRes.data?.alerts || [])
    if (!notifRes.error) setNotifications(notifRes.data?.notifications || [])
  }

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const skip = Promise.resolve({ data: null })
      const [summaryRes, fleetRes, playerRes] = await Promise.all([
        caps.fleetAdmin ? getAnalyticsSummary() : skip,
        caps.fleetAdmin ? getFleetAnalytics() : skip,
        caps.fleetAdmin ? getPlayerAnalytics('user-demo-001') : skip,
      ])
      if (!mounted) return
      if (summaryRes.error) setError(summaryRes.error)
      else setSummary(summaryRes.data)
      if (!fleetRes.error) setFleet(fleetRes.data)
      if (!playerRes.error) setPlayer(playerRes.data)
      await refreshAlertsAndHistory()
      if (mounted) setLoading(false)
    })()
    return () => {
      mounted = false
    }
  }, [])

  const openFleet = () => {
    const btn = document.querySelector('[data-testid="menu-fleet"]')
    if (btn) btn.click()
  }

  const handleAck = async (alertId) => {
    setAckingId(alertId)
    setActionMessage('')
    const { error: ackError, data } = await acknowledgeAlert(alertId, {})
    setAckingId('')
    if (ackError) {
      setActionMessage(ackError)
      return
    }
    setActionMessage(data?.message || `Acknowledged ${alertId}`)
    await refreshAlertsAndHistory()
  }

  const handleSendPush = async () => {
    setSendingNotif(true)
    setActionMessage('')
    const { error: sendError, data } = await sendNotification({
      userId: 'user-demo-001',
      channel: 'push',
      template: 'session_reminder',
    })
    setSendingNotif(false)
    if (sendError) {
      setActionMessage(sendError)
      return
    }
    setActionMessage(data?.message || 'Push queued')
    await refreshAlertsAndHistory()
  }

  const handleSendReminder = async () => {
    setSendingNotif(true)
    setActionMessage('')
    const { error: sendError, data } = await sendNotification({
      userId: 'user-demo-001',
      channel: 'email',
      template: 'session_reminder',
    })
    setSendingNotif(false)
    if (sendError) {
      setActionMessage(sendError)
      return
    }
    setActionMessage(data?.message || 'Notification sent')
    await refreshAlertsAndHistory()
  }

  const totalRevenue = fleets.reduce((a, f) => a + f.sessionRevenue30d, 0)
  const totalMargin = fleets.reduce((a, f) => a + f.contributionMargin30d, 0)

  return (
    <Box
      sx={{
        minHeight: '100%',
        background:
          'radial-gradient(1000px 420px at 0% 0%, rgba(15,110,86,0.2), transparent 50%), radial-gradient(800px 380px at 100% 10%, rgba(139,69,19,0.16), transparent 45%), #0e1216',
      }}
    >
      <PageScaffold
        title="Analytics"
        category="Cloud"
        tone="immersive"
        description="Fleet utilization, session volume, and operating financials across demo fleets."
      >
        {loading && <CircularProgress size={24} />}
        {error && <Alert severity="error">{error}</Alert>}

        <Stack spacing={3} sx={{ mt: loading ? 2 : 0 }}>
          {caps.venueAdmin && venueId ? <VenueFigures venueId={venueId} venueName={venue?.name} /> : null}
          {caps.venueAdmin && !venueId ? (
            <Typography color="text.secondary">Choose a venue to see its figures.</Typography>
          ) : null}
          {caps.fleetAdmin && (<>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <HeroMetric
              label="Sessions (7d)"
              value={summary?.sessionsCompleted ?? '—'}
              sub="analytics-sessions"
            />
            <HeroMetric
              label="Utilization"
              value={
                summary?.utilizationRate == null
                  ? '—'
                  : `${Math.round(Number(summary.utilizationRate) * 100)}%`
              }
              sub="analytics-utilization"
            />
            <HeroMetric
              label="Avg duration"
              value={
                summary?.averageDurationSeconds == null
                  ? '—'
                  : `${Math.round(Number(summary.averageDurationSeconds))}s`
              }
              sub="analytics-avg-duration"
            />
            <HeroMetric label="Active devices" value={summary?.activeDevices ?? '—'} />
            <HeroMetric label="Enrolled users" value={summary?.enrolledUsers ?? '—'} />
            <HeroMetric label="Fleet revenue 30d" value={usd(totalRevenue)} sub="analytics-fleet-revenue" />
            <HeroMetric label="Fleet margin 30d" value={usd(totalMargin)} sub="analytics-fleet-margin" />
          </Stack>

          <Box>
            <Typography variant="subtitle2" sx={{ color: 'rgba(255,255,255,0.7)', mb: 1 }}>
              Weekly session trend
            </Typography>
            <Stack direction="row" spacing={0.75} alignItems="flex-end" data-testid="analytics-trend" height={72}>
              {(summary?.weeklySessionTrend || []).map((n, i) => (
                <Box
                  key={`t-${i}`}
                  sx={{
                    flex: 1,
                    height: `${Math.max(12, n * 7)}%`,
                    borderRadius: 1,
                    background: 'linear-gradient(180deg, #3DDC97, #0F6E56)',
                    opacity: 0.85,
                  }}
                  title={String(n)}
                />
              ))}
            </Stack>
            <Typography variant="caption" color="text.secondary">
              {(summary?.weeklySessionTrend || []).join(' → ')}
            </Typography>
          </Box>

          {player ? (
            <Box data-testid="analytics-player">
              <Typography variant="h6" sx={{ color: '#fff', fontWeight: 700, mb: 1 }}>
                Player analytics
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {(player.playerName || player.userId) +
                  ` · ${player.sessionCount ?? 0} sessions · ${Math.round(Number(player.averageDurationSeconds || 0))}s avg`}
              </Typography>
            </Box>
          ) : null}

          {fleet ? (
            <Box data-testid="analytics-fleet-live">
              <Typography variant="h6" sx={{ color: '#fff', fontWeight: 700, mb: 1.5 }}>
                Fleet utilization
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                {fleet.sessionCount ?? 0} sessions ·{' '}
                {Math.round(Number(fleet.utilizationRate || 0) * 100)}% utilization ·{' '}
                {fleet.deviceCounts?.online ?? 0}/{fleet.deviceCounts?.total ?? 0} devices online
                {fleet.openAlertCount ? ` · ${fleet.openAlertCount} open alerts` : ''}
              </Typography>
              <Stack spacing={1} data-testid="analytics-fleet-venues">
                {(fleet.venues || []).map((venue) => (
                  <Typography
                    key={venue.venueId}
                    variant="body2"
                    sx={{ color: 'rgba(255,255,255,0.8)' }}
                    data-testid={`analytics-fleet-venue-${venue.venueId}`}
                  >
                    {(venue.venueName || venue.venueId) +
                      ` · ${venue.sessionCount || 0} sessions · ${venue.onlineCount || 0}/${venue.deviceCount || 0} online`}
                  </Typography>
                ))}
              </Stack>
            </Box>
          ) : null}

          <Box>
            <Typography variant="h6" sx={{ color: '#fff', fontWeight: 700, mb: 1.5 }}>
              Fleet financial comparison
            </Typography>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
              {fleets.map((fleet) => (
                <FleetCard key={fleet.fleetId} fleet={fleet} onOpenFleet={openFleet} />
              ))}
            </Stack>
          </Box>

          <Box
            sx={{
              p: 2,
              borderRadius: 2,
              bgcolor: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <Typography variant="subtitle2" sx={{ color: '#fff', mb: 1 }}>
              Financial measurement capabilities
            </Typography>
            <Typography variant="body2" color="text.secondary" component="div">
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li>Per-device session revenue, average ticket, utilization, and contribution margin</li>
                <li>Content royalty, license cost, maintenance contract accrual, and parts spend</li>
                <li>Fleet rollups for downtown entertainment vs theme-park operating models</li>
                <li>Deep-link into Fleet for units that need attention (offline, update, degraded)</li>
              </ul>
            </Typography>
          </Box>

          {alerts.length === 0 && (
            <Typography variant="body2" color="text.secondary" data-testid="analytics-alerts-empty">
              No open alerts.
            </Typography>
          )}
          <Stack spacing={1} data-testid="analytics-alerts">
            {alerts.map((alert) => {
              const id = alert.alertId || alert.id
              return (
                <Alert
                  key={id}
                  severity={alert.severity === 'info' ? 'info' : 'warning'}
                  data-testid={`analytics-alert-${id}`}
                  action={
                    id ? (
                      <Button
                        color="inherit"
                        size="small"
                        disabled={ackingId === id || alert.status === 'acknowledged'}
                        data-testid={`ack-alert-${id}`}
                        onClick={() => handleAck(id)}
                      >
                        {ackingId === id ? 'Ack…' : 'Ack'}
                      </Button>
                    ) : null
                  }
                >
                  {alert.message}
                </Alert>
              )
            })}
          </Stack>
          </>)}

          {caps.accountOwner && (
          <Box
            data-testid="analytics-notifications"
            sx={{
              p: 2,
              borderRadius: 2,
              bgcolor: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="subtitle2" sx={{ color: '#fff' }}>
                Notification history
              </Typography>
              {caps.cloudAdmin ? (
              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={sendingNotif}
                  data-testid="send-session-reminder"
                  onClick={handleSendReminder}
                >
                  {sendingNotif ? 'Sending…' : 'Send reminder'}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={sendingNotif}
                  data-testid="send-push-reminder"
                  onClick={handleSendPush}
                >
                  {sendingNotif ? 'Sending…' : 'Send push'}
                </Button>
              </Stack>
              ) : null}
            </Stack>
            {notifications.length === 0 ? (
              <Typography variant="body2" color="text.secondary" data-testid="analytics-notifications-empty">
                No notifications yet.
              </Typography>
            ) : (
              <Stack spacing={0.75} component="ul" sx={{ m: 0, pl: 2 }}>
                {notifications.slice(0, 8).map((n) => (
                  <Typography
                    key={n.notificationId || n.id}
                    component="li"
                    variant="body2"
                    color="text.secondary"
                    data-testid={`notification-${n.notificationId || n.id}`}
                  >
                    {(n.templateId || n.template || 'notification') +
                      ` · ${n.channel || 'email'} · ${n.status || 'queued'}`}
                  </Typography>
                ))}
              </Stack>
            )}
          </Box>
          )}

          {actionMessage ? (
            <Alert severity="info" data-testid="analytics-action-message">
              {actionMessage}
            </Alert>
          ) : null}
        </Stack>
      </PageScaffold>
    </Box>
  )
}
