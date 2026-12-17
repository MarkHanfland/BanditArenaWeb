import React from 'react'
import { Box, Button, Typography } from '@mui/material'
import { bookingWhen, bookingsCsv } from './venueSettingsForm'

export function downloadBookings(bookings) {
  const url = URL.createObjectURL(new Blob([`﻿${bookingsCsv(bookings)}`], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'upcoming-bookings.csv'
  link.click()
  URL.revokeObjectURL(url)
}

/** The bookings a change affects, so the person can see who before they say yes. */
export function BookingList({ bookings, timeZone }) {
  if (!bookings?.length) return null
  return (
    <Box sx={{ mt: 1 }}>
      <Box
        component="ul"
        tabIndex={0}
        aria-label="Affected bookings"
        data-testid="affected-bookings"
        sx={{ m: 0, pl: 3, maxHeight: 160, overflowY: 'auto' }}
      >
        {bookings.map((row) => (
          <Typography component="li" variant="body2" key={row.slotId}>
            {[bookingWhen(row.startTime, timeZone), row.machineName, row.playerName].filter(Boolean).join(' · ')}
          </Typography>
        ))}
      </Box>
      <Button size="small" onClick={() => downloadBookings(bookings)} data-testid="download-bookings">Download this list</Button>
    </Box>
  )
}
