import React, { useEffect, useState } from 'react'
import { Box, Card, CardContent, Chip, LinearProgress, Stack, Typography } from '@mui/material'
import { getModelInventoryPreset } from '../../../../api/cloud'
import { useAuth } from '../../../../auth/useAuth'
import { extractGroupsFromUser } from '../../../../auth/rolePermissions'
import { canSeeHardwareIdentity, hardwareView } from '../treadmillHardware'
import TreadmillViewer from './TreadmillViewer'

function toneColor(tone) {
  if (tone === 'success') return 'success'
  if (tone === 'error') return 'error'
  if (tone === 'warning') return 'warning'
  return 'default'
}

function inferProductId(machine = {}) {
  const value = String(machine.productId || machine.banditProductId || machine.model || '')
  if (value === 'product-demo-treadmill' || value === 'BanditArena-Alpha') return 'bandit-arena-core'
  if (value.startsWith('bandit-arena-') || value.startsWith('product-')) return value
  if (/pro/i.test(value)) return 'bandit-arena-pro'
  if (/core/i.test(value)) return 'bandit-arena-core'
  return 'bandit-arena-core'
}

function Row({ label, value, testId }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.6 }} data-testid={testId}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 650, textAlign: 'right' }}>{value}</Typography>
    </Box>
  )
}

function HardwareCard({ title, children, testId }) {
  return (
    <Card
      data-testid={testId}
      sx={{
        borderColor: 'divider',
        borderWidth: 1,
        borderStyle: 'solid',
        boxShadow: 'none',
      }}
    >
      <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Typography variant="subtitle2" sx={{ letterSpacing: 0.4, mb: 0.5 }}>{title}</Typography>
        {children}
      </CardContent>
    </Card>
  )
}

function IdentityCell({ label, value, testId }) {
  if (!value) return null
  return (
    <Box data-testid={testId} sx={{ minWidth: 120 }}>
      <Typography variant="caption" sx={{ color: '#888', letterSpacing: 0.6, fontSize: '9px' }}>{label}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 650 }}>{value}</Typography>
    </Box>
  )
}

export default function TreadmillTab({ live }) {
  const { user } = useAuth()
  const machine = live?.machine && typeof live.machine === 'object' ? live.machine : {}
  const showIdentity = canSeeHardwareIdentity(extractGroupsFromUser(user))
  const [modelGlbUrl, setModelGlbUrl] = useState('')
  const productId = inferProductId(machine)

  useEffect(() => {
    if (!productId) {
      setModelGlbUrl('')
      return undefined
    }
    let cancelled = false
    getModelInventoryPreset(productId).then((result) => {
      if (cancelled) return
      setModelGlbUrl(result.data?.product?.modelGlbUrl || '')
    })
    return () => {
      cancelled = true
    }
  }, [productId])

  const view = hardwareView({
    machine,
    sample: machine.sample || null,
    services: machine.services || [],
    showIdentity,
    modelGlbUrl,
  })

  return (
    <Box
      data-testid="treadmill-tab"
      sx={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: { xs: 'column', md: 'row' },
        gap: 1.5,
        p: 1.5,
        overflow: 'hidden',
      }}
    >
      <Box sx={{ flex: { md: '1 1 58%' }, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <TreadmillViewer
          modelId={view.model.modelId}
          revision={view.model.revision}
          src={view.model.glb}
        />
        <Box
          data-testid="treadmill-identity"
          sx={{
            mt: 1,
            px: 1.25,
            py: 1,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1.5,
            bgcolor: 'rgba(255,255,255,0.03)',
            borderRadius: 1,
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <IdentityCell label="MODEL" value={view.model.name} testId="treadmill-model-name" />
          <IdentityCell label="SERIAL" value={view.model.serial} testId="treadmill-serial" />
          <IdentityCell label="HARDWARE REVISION" value={view.model.hardwareRevision} testId="treadmill-revision" />
          <IdentityCell label="RUNTIME" value={view.model.runtimeVersion} testId="treadmill-runtime" />
          <IdentityCell label="CONTROLLER FIRMWARE" value={view.model.firmwareVersion} testId="treadmill-firmware" />
          <IdentityCell label="RIDER HEIGHT" value={view.model.heightRange} testId="treadmill-height-range" />
          <IdentityCell label="MAX RIDER WEIGHT" value={view.model.maxWeight} testId="treadmill-max-weight" />
        </Box>
      </Box>
      <Stack spacing={1.25} sx={{ flex: { md: '1 1 42%' }, minWidth: 0, minHeight: 0, overflow: 'auto' }}>
        <HardwareCard title="Hardware Safety Gates" testId="treadmill-gates">
          <Chip size="small" color={toneColor(view.gate.tone)} label={view.gate.label} data-testid="treadmill-gate-pill" sx={{ mb: 1 }} />
          <Row label="Tracking confidence" value={view.gate.tracking} testId="treadmill-tracking" />
          <Row label="Safety latch" value={view.gate.latch} testId="treadmill-latch" />
          <Row label="Measured rider height" value={view.gate.height} testId="treadmill-height" />
          <Row label="Boundary sensor" value={view.gate.boundary} testId="treadmill-boundary" />
        </HardwareCard>
        <HardwareCard title="Drive, Actuators & Barrier" testId="treadmill-mechanics">
          <Typography variant="caption" color="text.secondary">Drive system</Typography>
          <Row label="Motor RPM" value={view.mechanics.rpm} testId="treadmill-rpm" />
          <Row label="Phase current" value={view.mechanics.phaseCurrent} />
          <Row label="Motor temperature" value={view.mechanics.motorTemp} />
          <Row label="Controller temperature" value={view.mechanics.controllerTemp} />
          <Row label="DC bus voltage" value={view.mechanics.busVoltage} />
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Tilt and elevation</Typography>
          <Row label="Roll" value={view.mechanics.roll} testId="treadmill-roll" />
          <Row label="Pitch" value={view.mechanics.pitch} testId="treadmill-pitch" />
          <Row label="Roll / pitch limit" value={view.mechanics.tiltLimit} />
          <Row label="Actuator health" value={view.mechanics.actuator} />
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Barrier and E-stop</Typography>
          <Row label="Barrier pressure" value={view.mechanics.pressure} />
          <Row label="E-stop loop" value={view.mechanics.estop} />
        </HardwareCard>
        <HardwareCard title="Optical Tracking & Staged Media" testId="treadmill-optical">
          <Row label="Depth cameras" value={view.optical.cameras} testId="treadmill-cameras" />
          {view.optical.calibration ? <Row label="Last extrinsic calibration" value={view.optical.calibration} testId="treadmill-calibration" /> : null}
          <Box sx={{ mt: 1 }} data-testid="treadmill-storage">
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="body2" color="text.secondary">Disk free</Typography>
              <Typography variant="body2" sx={{ fontWeight: 650 }}>{view.optical.storageLabel}</Typography>
            </Box>
            {view.optical.storagePct != null ? (
              <LinearProgress variant="determinate" value={view.optical.storagePct} sx={{ mt: 0.75, height: 8, borderRadius: 4 }} />
            ) : null}
          </Box>
          <Row label="Installed titles" value={view.optical.installedPaks} />
          <Row label="Logs awaiting upload" value={view.optical.queuedLogs} />
        </HardwareCard>
      </Stack>
    </Box>
  )
}
