import React, { useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material'
import { AuthProvider } from './useAuth'
import Dashboard from '../AppDashboard'
import {
  ROLE_OPERATOR,
  ROLE_TECHNICIAN,
  ROLE_VENUE_ADMIN,
  ROLE_FLEET_ADMIN,
  ROLE_CLOUD_ADMIN,
  ROLE_ACCOUNT_OWNER,
  ROLE_BILLING_ADMIN,
  ROLE_FRONT_DESK,
  ROLE_ORG_ADMIN,
  ROLE_INSTRUCTOR,
  ROLE_SUPPORT,
} from './rolePermissions'

const ROLE_ALIAS = {
  'venue-admin': ROLE_VENUE_ADMIN,
  venueAdmin: ROLE_VENUE_ADMIN,
  'bandit-venue-admin': ROLE_VENUE_ADMIN,
  'front-desk': ROLE_FRONT_DESK,
  frontDesk: ROLE_FRONT_DESK,
  'bandit-front-desk': ROLE_FRONT_DESK,
  'org-admin': ROLE_ORG_ADMIN,
  orgAdmin: ROLE_ORG_ADMIN,
  'bandit-org-admin': ROLE_ORG_ADMIN,
  instructor: ROLE_INSTRUCTOR,
  'bandit-instructor': ROLE_INSTRUCTOR,
  support: ROLE_SUPPORT,
  'bandit-support': ROLE_SUPPORT,
  'account-owner': ROLE_ACCOUNT_OWNER,
  accountOwner: ROLE_ACCOUNT_OWNER,
  'bandit-account-owner': ROLE_ACCOUNT_OWNER,
  'cloud-admin': ROLE_CLOUD_ADMIN,
  cloudAdmin: ROLE_CLOUD_ADMIN,
  'bandit-cloud-admin': ROLE_CLOUD_ADMIN,
  'fleet-admin': ROLE_FLEET_ADMIN,
  fleetAdmin: ROLE_FLEET_ADMIN,
  'bandit-fleet-admin': ROLE_FLEET_ADMIN,
  'billing-admin': ROLE_BILLING_ADMIN,
  billingAdmin: ROLE_BILLING_ADMIN,
  'bandit-billing-admin': ROLE_BILLING_ADMIN,
  operator: ROLE_OPERATOR,
  'bandit-operator': ROLE_OPERATOR,
  technician: ROLE_TECHNICIAN,
  'bandit-technician': ROLE_TECHNICIAN,
}

const GROUP_BY_ROLE = {
  [ROLE_OPERATOR]: 'bandit-operator',
  [ROLE_TECHNICIAN]: 'bandit-technician',
  [ROLE_VENUE_ADMIN]: 'bandit-venue-admin',
  [ROLE_FLEET_ADMIN]: 'bandit-fleet-admin',
  [ROLE_CLOUD_ADMIN]: 'bandit-cloud-admin',
  [ROLE_ACCOUNT_OWNER]: 'bandit-account-owner',
  [ROLE_BILLING_ADMIN]: 'bandit-billing-admin',
  [ROLE_FRONT_DESK]: 'bandit-front-desk',
  [ROLE_ORG_ADMIN]: 'bandit-org-admin',
  [ROLE_INSTRUCTOR]: 'bandit-instructor',
  [ROLE_SUPPORT]: 'bandit-support',
}

/** A mock token; with e2eTokenTtl=<seconds> it carries an exp so a test can let the login expire. */
function mockAccessToken() {
  const ttl = Number(new URLSearchParams(window.location.search).get('e2eTokenTtl'))
  if (!(ttl > 0)) return '__e2e_mock_token__'
  const body = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + ttl }))
    .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `e2e.${body}.mock`
}

export default function MockLoginShell() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState(ROLE_OPERATOR)
  const [error, setError] = useState('')
  const [session, setSession] = useState(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const username = params.get('e2eUser')
    const role = ROLE_ALIAS[params.get('e2eRole') || ''] || ROLE_VENUE_ADMIN
    if (!username || !GROUP_BY_ROLE[role]) return
    setSession({
      accessToken: '__e2e_mock_token__',
      user: {
        userId: username,
        username,
        groups: [GROUP_BY_ROLE[role]],
      },
    })
  }, [])

  const handleLogin = () => {
    if (!username.trim() || !password.trim()) {
      setError('Username and password are required.')
      return
    }

    setError('')
    setSession({
      accessToken: mockAccessToken(),
      user: {
        userId: username.trim(),
        username: username.trim(),
        groups: [GROUP_BY_ROLE[role]],
      },
    })
  }

  if (session) {
    return (
      <AuthProvider
        initialAccessToken={session.accessToken}
        initialUser={session.user}
        onE2eSignOut={() => setSession(null)}
      >
        <Dashboard />
      </AuthProvider>
    )
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2 }}>
      <Card sx={{ width: '100%', maxWidth: 420 }}>
        <CardContent>
          <Typography variant="h5" sx={{ mb: 2 }}>
            Bandit Arena Login
          </Typography>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }} data-testid="login-error">
              {error}
            </Alert>
          )}
          <TextField
            fullWidth
            margin="normal"
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            inputProps={{ 'data-testid': 'login-username' }}
          />
          <TextField
            fullWidth
            margin="normal"
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            inputProps={{ 'data-testid': 'login-password' }}
          />
          <TextField
            fullWidth
            select
            margin="normal"
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            inputProps={{ 'data-testid': 'login-role' }}
          >
            <MenuItem value={ROLE_OPERATOR}>Operator</MenuItem>
            <MenuItem value={ROLE_TECHNICIAN}>Technician</MenuItem>
            <MenuItem value={ROLE_VENUE_ADMIN}>Venue Admin</MenuItem>
            <MenuItem value={ROLE_FLEET_ADMIN}>Fleet Admin</MenuItem>
            <MenuItem value={ROLE_CLOUD_ADMIN}>Cloud Admin</MenuItem>
            <MenuItem value={ROLE_ACCOUNT_OWNER}>Account Owner</MenuItem>
            <MenuItem value={ROLE_BILLING_ADMIN}>Billing Admin</MenuItem>
            <MenuItem value={ROLE_FRONT_DESK}>Front Desk</MenuItem>
            <MenuItem value={ROLE_ORG_ADMIN}>Organization Admin</MenuItem>
            <MenuItem value={ROLE_INSTRUCTOR}>Instructor</MenuItem>
            <MenuItem value={ROLE_SUPPORT}>Support Agent</MenuItem>
          </TextField>
          <Button
            variant="contained"
            fullWidth
            sx={{ mt: 2 }}
            onClick={handleLogin}
            data-testid="login-submit"
          >
            Sign In
          </Button>
        </CardContent>
      </Card>
    </Box>
  )
}
