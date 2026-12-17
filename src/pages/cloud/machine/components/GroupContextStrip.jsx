import React from 'react'
import { Box, Button, Stack, Typography } from '@mui/material'
import { fleetTileStyle, hexToRgba, pillInk } from '../../liveQueue'

export default function GroupContextStrip({ party, onOpenInstance }) {
  if (!party) return null
  const ink = pillInk(party.color)
  return (
    <Stack
      direction="row"
      spacing={1}
      useFlexGap
      flexWrap="wrap"
      alignItems="center"
      data-testid="machine-group-strip"
      sx={{
        mx: 0,
        mt: 0.75,
        mb: 0.5,
        px: 1.25,
        py: 0.75,
        borderRadius: 1,
        border: `1px solid ${party.color}`,
        borderLeft: `4px solid ${party.color}`,
        bgcolor: hexToRgba(party.color, 0.14),
      }}
    >
      <Typography sx={{ color: '#fff', fontWeight: 700, fontSize: 14 }} data-testid="machine-group-strip-title">
        {party.strip}
      </Typography>
      <Box sx={{ flex: 1 }} />
      {party.siblings.map((bay) => {
        const style = fleetTileStyle(bay.state)
        return (
          <Button
            key={bay.instanceId}
            size="small"
            disabled={bay.current}
            onClick={() => onOpenInstance?.(bay.instanceId)}
            data-testid={`machine-sibling-${bay.instanceId}`}
            sx={{
              minHeight: 28,
              textTransform: 'none',
              fontWeight: 700,
              borderRadius: 999,
              color: bay.current ? ink : '#fff',
              bgcolor: bay.current ? party.color : 'transparent',
              border: `1px solid ${bay.current ? party.color : style.border}`,
              '&.Mui-disabled': {
                color: ink,
                bgcolor: party.color,
                borderColor: party.color,
              },
            }}
          >
            {bay.label}
          </Button>
        )
      })}
    </Stack>
  )
}
