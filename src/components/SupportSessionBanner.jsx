import React, { useEffect, useState } from 'react'
import { Box, Button, Typography } from '@mui/material'
import { endSupportSession, getSupportSession, subscribeSupportSession } from '../api/cloud/supportSession'

const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** What the banner says for a session, or null when none is in use. Exported for tests. */
export function supportBannerText(session) {
  if (!session) return null
  if (session.kind === 'impersonation') {
    const who = session.customerName || session.operatorId
    return `You are acting as the administrator of ${who} until ${time(session.expiresAt)}. Everything you do is recorded with your name.`
  }
  return `You are reading ${session.operatorId}'s records for ticket ${session.ticketId} until ${time(session.expiresAt)}. You cannot change anything.`
}

/** G-157: always on screen while a Cloud Administrator impersonates or a Support Agent uses access. */
export default function SupportSessionBanner() {
  const [session, setSession] = useState(() => getSupportSession())
  useEffect(() => subscribeSupportSession(() => setSession(getSupportSession())), [])
  // An expired session ends by itself; check every 15 s so the banner does not outlive it.
  useEffect(() => {
    if (!session) return undefined
    const timer = window.setInterval(() => {
      if (!getSupportSession()) {
        endSupportSession()
        setSession(null)
      }
    }, 15000)
    return () => window.clearInterval(timer)
  }, [session])
  const text = supportBannerText(session)
  if (!text) return null
  return (
    <Box
      role="status" data-testid="support-session-banner"
      sx={{ px: 3, py: 1, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', backgroundColor: '#4a3a12', color: '#f3f6f7' }}
    >
      <Typography sx={{ flex: 1, minWidth: 240 }}>{text}</Typography>
      <Button color="inherit" variant="outlined" onClick={endSupportSession} data-testid="support-session-end" sx={{ minHeight: 44 }}>
        {session.kind === 'impersonation' ? 'Stop acting as administrator' : 'Stop using access'}
      </Button>
    </Box>
  )
}
