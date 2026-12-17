import React, { useState } from 'react'
import { Box, Tab, Tabs } from '@mui/material'
import DashboardTab from './components/DashboardTab'
import UserTab from './components/UserTab'
import TreadmillTab from './components/TreadmillTab'
import ServicesTab from './components/ServicesTab'
import EventsTab from './components/EventsTab'
import GroupContextStrip from './components/GroupContextStrip'
import SafetyGatePanel from './components/SafetyGatePanel'
import { setMachineConsoleTarget } from './services/api'

const TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'user', label: 'User' },
  { id: 'treadmill', label: 'Treadmill' },
  { id: 'services', label: 'Services' },
  { id: 'events', label: 'Events' },
]

/** The panel is a fixed height and clips, so a tab that can be taller than the screen scrolls by itself. */
function ScrollPanel({ children }) {
  return <Box data-testid="machine-tab-scroll" sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pt: 1 }}>{children}</Box>
}

export default function MachineDetail({
  venueId,
  instanceId,
  live,
  party = null,
  gate = null,
  onOpenInstance,
  onReassign,
  onDrop,
  gateBusy = false,
  dispatchState = '',
  idleGate = null,
}) {
  const [tab, setTab] = useState('dashboard')
  setMachineConsoleTarget({
    venueId,
    instanceId,
    services: live?.machine?.services || [],
    safetyEvents: live?.transitions || [],
    legalHoldSessionIds: live?.machine?.legalHoldSessionIds || live?.legalHoldSessionIds || [],
    sessionId: live?.machine?.playerSession?.sessionId || '',
    sample: live?.machine?.sample || null,
    stats: live?.machine?.stats || null,
    tread: live?.machine?.tread || null,
    openxrRuntimeName: live?.machine?.openxrRuntimeName || '',
  })

  return (
    <Box
      data-testid="machine-detail-screen"
      sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, height: '100%', overflow: 'hidden' }}
    >
      <Tabs
        value={tab}
        onChange={(_, value) => setTab(value)}
        variant="scrollable"
        scrollButtons="auto"
        aria-label="Machine screens"
        data-testid="machine-detail-tabs"
        sx={{ borderBottom: 1, borderColor: 'divider', flexShrink: 0, minHeight: 40 }}
      >
        {TABS.map((item) => (
          <Tab key={item.id} value={item.id} label={item.label} data-testid={`machine-tab-${item.id}`} />
        ))}
      </Tabs>
      <GroupContextStrip party={party} onOpenInstance={onOpenInstance} />
      <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {(tab === 'dashboard' || tab === 'user') && gate?.show ? (
          <SafetyGatePanel
            rows={gate.rows}
            needsAction={gate.needsAction}
            canReassign={gate.canReassign}
            busy={gateBusy}
            onReassign={onReassign}
            onDrop={onDrop}
          />
        ) : null}
        {tab === 'dashboard' ? (
          <DashboardTab live={live} party={party} dispatchState={dispatchState} idleGate={idleGate} />
        ) : null}
        {tab === 'user' ? <ScrollPanel><UserTab live={live} /></ScrollPanel> : null}
        {tab === 'treadmill' ? <TreadmillTab live={live} /> : null}
        {tab === 'services' ? <ServicesTab live={live} /> : null}
        {tab === 'events' ? <ScrollPanel><EventsTab live={live} /></ScrollPanel> : null}
      </Box>
    </Box>
  )
}
