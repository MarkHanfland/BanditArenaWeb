import React from 'react'
import { Box, Button, Chip, Stack, Typography } from '@mui/material'

function tone(ok) {
  if (ok === true) return 'success'
  if (ok === false) return 'error'
  return 'default'
}

export default function SafetyGatePanel({
  rows = [],
  needsAction = false,
  canReassign = false,
  busy = false,
  onReassign,
  onDrop,
}) {
  if (!rows.length) return null
  return (
    <Stack
      spacing={0.75}
      data-testid="machine-safety-gate"
      sx={{
        mx: 1,
        mt: 0.75,
        mb: 0.5,
        px: 1.25,
        py: 1,
        borderRadius: 1,
        border: '1px solid rgba(255,183,77,0.65)',
        bgcolor: 'rgba(255,183,77,0.08)',
      }}
    >
      <Typography sx={{ color: '#ffb74d', fontWeight: 700, fontSize: 12, letterSpacing: 0.6 }}>
        SAFE-014
      </Typography>
      <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
        {rows.map((row) => (
          <Chip
            key={row.id}
            size="small"
            color={tone(row.ok)}
            variant={row.ok == null ? 'outlined' : 'filled'}
            label={`${row.label} · ${row.detail}`}
            data-testid={`machine-gate-${row.id}`}
            sx={{ height: 24, fontWeight: 600 }}
          />
        ))}
      </Stack>
      {needsAction ? (
        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            variant="outlined"
            disabled={busy || !canReassign}
            onClick={onReassign}
            data-testid="machine-reassign-bay"
            sx={{ minHeight: 32, color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
          >
            Move Rider
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="warning"
            disabled={busy}
            onClick={onDrop}
            data-testid="machine-drop-member"
            sx={{ minHeight: 32 }}
          >
            Drop Member
          </Button>
        </Stack>
      ) : null}
    </Stack>
  )
}

export function IdleGateChecklist({ rows = [] }) {
  return (
    <Box
      data-testid="machine-idle-gate"
      sx={{
        flex: 1,
        minWidth: 0,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        gap: 1.25,
        px: 3,
        py: 2,
        bgcolor: '#181c20',
      }}
    >
      <Typography sx={{ color: '#8b949e', fontWeight: 700, letterSpacing: 1, fontSize: 12 }}>
        SAFE-014
      </Typography>
      <Typography sx={{ color: '#fff', fontWeight: 700, fontSize: 16, mb: 0.5 }}>
        Hardware safety gate
      </Typography>
      <Stack spacing={1}>
        {rows.map((row) => (
          <Stack key={row.id} direction="row" spacing={1} alignItems="center" data-testid={`machine-idle-gate-${row.id}`}>
            <Chip
              size="small"
              color={row.ok ? 'success' : 'warning'}
              label={row.ok ? 'Pass' : 'Check'}
              sx={{ height: 22, minWidth: 64, fontWeight: 700 }}
            />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ color: '#fff', fontWeight: 700, fontSize: 14 }}>{row.label}</Typography>
              <Typography variant="caption" sx={{ color: '#8b949e' }}>{row.detail}</Typography>
            </Box>
          </Stack>
        ))}
      </Stack>
    </Box>
  )
}
