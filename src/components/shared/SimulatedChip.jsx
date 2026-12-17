import React from 'react'
import { Chip } from '@mui/material'

/** Marks a session or machine with no real Player (FR-SW-CFG-011). Shows nothing when there is one. */
export default function SimulatedChip({ when, testId }) {
  if (when !== true) return null
  return (
    <Chip
      size="small"
      variant="outlined"
      color="info"
      label="Simulated"
      title="No one played this. It is left out of totals, charges, and Player history."
      data-testid={testId}
    />
  )
}
