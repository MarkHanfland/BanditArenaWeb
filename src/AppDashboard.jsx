import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AppBar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Link,
  Toolbar,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { visuallyHidden } from '@mui/utils'
import { MAIN_STAGE_SX, NAV_RAIL_SX, SHELL_HEIGHT } from './components/shared/responsiveLayout'
import DashboardIcon from '@mui/icons-material/Dashboard'
import SpeedIcon from '@mui/icons-material/Speed'
import DeviceHubIcon from '@mui/icons-material/DeviceHub'
import ReportProblemIcon from '@mui/icons-material/ReportProblem'
import TuneIcon from '@mui/icons-material/Tune'
import LogoutIcon from '@mui/icons-material/Logout'
import StopCircleIcon from '@mui/icons-material/StopCircle'
import PlayCircleFilledWhiteIcon from '@mui/icons-material/PlayCircleFilledWhite'
import PageErrorBanner from './components/PageErrorBanner'
import SupportSessionBanner from './components/SupportSessionBanner'
import { getSupportSession, subscribeSupportSession } from './api/cloud/supportSession'
import { clearPageError } from './pageError'
import { mayLeavePage } from './session/unsavedChanges'
import GroupIcon from '@mui/icons-material/Group'
import PaymentsIcon from '@mui/icons-material/Payments'
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts'
import BusinessIcon from '@mui/icons-material/Business'
import InsightsIcon from '@mui/icons-material/Insights'
import HubIcon from '@mui/icons-material/Hub'
import MovieIcon from '@mui/icons-material/Movie'
import EventIcon from '@mui/icons-material/Event'
import SettingsIcon from '@mui/icons-material/Settings'
import ExpandLess from '@mui/icons-material/ExpandLess'
import ExpandMore from '@mui/icons-material/ExpandMore'
import TimelineIcon from '@mui/icons-material/Timeline'
import NotificationsIcon from '@mui/icons-material/Notifications'
import SystemUpdateAltIcon from '@mui/icons-material/SystemUpdateAlt'
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart'
import SupportAgentIcon from '@mui/icons-material/SupportAgent'
import WifiIcon from '@mui/icons-material/Wifi'
import CloudUploadIcon from '@mui/icons-material/CloudUpload'
import VideoLibraryIcon from '@mui/icons-material/VideoLibrary'
import CardMembershipIcon from '@mui/icons-material/CardMembership'
import LocalOfferIcon from '@mui/icons-material/LocalOffer'
import DevicesIcon from '@mui/icons-material/Devices'
import ApartmentIcon from '@mui/icons-material/Apartment'
import PlaceIcon from '@mui/icons-material/Place'
import BadgeIcon from '@mui/icons-material/Badge'
import PersonIcon from '@mui/icons-material/Person'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import AttachMoneyIcon from '@mui/icons-material/AttachMoney'
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings'
import ApiIcon from '@mui/icons-material/Api'
import PaletteIcon from '@mui/icons-material/Palette'
import FactCheckIcon from '@mui/icons-material/FactCheck'
import PlaylistAddCheckIcon from '@mui/icons-material/PlaylistAddCheck'
import AssignmentLateIcon from '@mui/icons-material/AssignmentLate'
import SchoolIcon from '@mui/icons-material/School'
import QueueIcon from '@mui/icons-material/Queue'
import ScienceIcon from '@mui/icons-material/Science'
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import MenuIcon from '@mui/icons-material/Menu'
import CloseIcon from '@mui/icons-material/Close'

import MediaPage from './pages/cloud/MediaPage'
import UsersPage from './pages/cloud/UsersPage'
import BillingPage from './pages/cloud/BillingPage'
import StaffPage, { AcceptStaffInvite } from './pages/cloud/StaffPage'
import MyProfilePage from './pages/cloud/MyProfilePage'
import { captureStaffInvite } from './pages/cloud/staffInvite'
import AccountsPage from './pages/cloud/AccountsPage'
import UsagePage from './pages/cloud/UsagePage'
import AuditPage from './pages/cloud/AuditPage'
import FleetPage from './pages/cloud/FleetPage'
import ReservationsPage from './pages/cloud/ReservationsPage'
import LiveQueuePage from './pages/cloud/LiveQueuePage'
import CohortRosterPage from './pages/cloud/CohortRosterPage'
import VenueSimulatorPage from './pages/cloud/VenueSimulatorPage'
import VenueConfigurationPage from './pages/cloud/VenueConfigurationPage'
import VenueMachinesPage from './pages/cloud/VenueMachinesPage'
import VenueDashboardPage from './pages/cloud/VenueDashboardPage'
import HomeTreadmillPage from './pages/cloud/HomeTreadmillPage'
import SessionHistoryPage from './pages/cloud/SessionHistoryPage'
import ServiceLogsPage from './pages/cloud/ServiceLogsPage'
import IncidentsPage from './pages/cloud/IncidentsPage'
import SupportPage from './pages/cloud/SupportPage'
import OrganizationsPage from './pages/cloud/OrganizationsPage'
import OnboardingPage from './pages/cloud/OnboardingPage'

import { useAuth } from './auth/useAuth'
import {
  canOperateDevice,
  extractGroupsFromUser,
  filterMenuGroups,
  fleetVenueGated,
  getAllowedMenuIds,
  keepOrgFleetOnHome,
  landingMenuId,
  ROLE_ACCOUNT_OWNER,
  deriveUserRole,
} from './auth/rolePermissions'
import { DeviceOfflinePanel } from './components/shared/DeviceOfflineBanner'
import DeviceStatusBand from './components/shared/DeviceStatusBand'
import SafetyStopConfirmDialog from './components/shared/SafetyStopConfirmDialog'
import ConsoleErrorBoundary from './components/shared/ConsoleErrorBoundary'
import { PlayerSessionProvider, SESSION_PHASE, usePlayerSession } from './session/PlayerSessionContext'
import { MediaSelectionProvider, useMediaSelection } from './session/MediaSelectionContext'
import { HeaderVenueSelect, SidebarVenuePrompt, useVenue, VenueProvider, VenueScopeSync } from './session/VenueContext'
import MediaSelectionFlow from './pages/cloud/MediaSelectionFlow'
import { isCloudDeployment } from './config/runtime'
import { jwtExpiryMs, recoverExpiredSession } from './auth/expiredSession'
import { staffSessionIsStale } from './auth/staffSession'
import { getMyProfile } from './api/cloud'
import ProfileAvatar from './pages/cloud/ProfileAvatar'
import { useOfflineSession } from './auth/useOfflineSession'
import {
  setAuthToken,
  clearAuthToken,
  setRefreshCallback,
  setLoginCallback,
  getTelemetryCurrent,
  triggerSafetyStop,
  triggerSafetyStart,
  getAuthInfo,
} from './api/device'
import { setCloudAuthToken, clearCloudAuthToken, setCloudOperatorId, setCloudRefreshCallback, setCloudLoginCallback, getOnboardingChecklist, getDispatchQueue, getVenue } from './api/cloud'
import {
  MENU_GROUP,
  MENU_LEAF_CATALOG,
  buildMenuGroups,
  findGroupIdForItem,
  initialExpandedGroupIds,
  isAdminCenterMenu,
} from './nav/consoleMenu'
import { ConsoleChrome, HeaderScopeControl } from './session/ConsoleChrome'

const IMPLEMENTED_PANELS = {
  media: () => <MediaPage mode="library" />,
  'media-catalog': () => <MediaPage mode="catalog" />,
  users: () => <UsersPage />,
  reservations: () => <ReservationsPage />,
  'live-queue': () => <LiveQueuePage />,
  cohorts: () => <CohortRosterPage />,
  'venue-configuration': () => <VenueConfigurationPage />,
  'venue-machines': () => <VenueMachinesPage />,
  venue: () => <VenueHomeOrDashboard />,
  staff: () => <StaffPage />,
  accounts: () => <AccountsPage />,
  billing: () => <BillingPage />,
  usage: () => <UsagePage />,
  audit: () => <AuditPage />,
  fleet: () => <FleetPage />,
  sessions: () => <SessionHistoryPage />,
  incidents: () => <IncidentsPage />,
  'service-logs': () => <ServiceLogsPage />,
  'venue-simulator': () => <VenueSimulatorPage />,
  support: () => <SupportPage />,
  organizations: () => <OrganizationsPage />,
  onboarding: () => <OnboardingPage onContinue={() => window.dispatchEvent(new CustomEvent('bandit:open-reservations'))} />,
}

const MENU_ICONS = {
  dashboard: <DashboardIcon />,
  treadmill: <SpeedIcon />,
  services: <DeviceHubIcon />,
  events: <ReportProblemIcon />,
  config: <TuneIcon />,
  onboarding: <PlaylistAddCheckIcon />,
  reservations: <EventIcon />,
  'live-queue': <QueueIcon />,
  'venue-configuration': <SettingsIcon />,
  'venue-machines': <DevicesIcon />,
  venue: <ApartmentIcon />,
  users: <GroupIcon />,
  staff: <ManageAccountsIcon />,
  sessions: <TimelineIcon />,
  incidents: <AssignmentLateIcon />,
  cohorts: <SchoolIcon />,
  notifications: <NotificationsIcon />,
  fleet: <HubIcon />,
  firmware: <SystemUpdateAltIcon />,
  diagnostics: <MonitorHeartIcon />,
  support: <SupportAgentIcon />,
  network: <WifiIcon />,
  media: <MovieIcon />,
  'media-catalog': <VideoLibraryIcon />,
  'media-uploads': <CloudUploadIcon />,
  'session-recordings': <VideoLibraryIcon />,
  billing: <PaymentsIcon />,
  accounts: <BusinessIcon />,
  organizations: <AccountTreeIcon />,
  subscriptions: <CardMembershipIcon />,
  pricing: <LocalOfferIcon />,
  usage: <InsightsIcon />,
  'device-analytics': <DevicesIcon />,
  'experience-analytics': <TrendingUpIcon />,
  'revenue-analytics': <AttachMoneyIcon />,
  roles: <AdminPanelSettingsIcon />,
  integrations: <ApiIcon />,
  branding: <PaletteIcon />,
  'service-logs': <ReportProblemIcon />,
  'venue-simulator': <ScienceIcon />,
  audit: <FactCheckIcon />,
}

const ITEMS_BY_ID = Object.fromEntries(
  MENU_LEAF_CATALOG.map((leaf) => [
    leaf.id,
    {
      id: leaf.id,
      label: leaf.label,
      implemented: leaf.implemented,
      phase: leaf.phase || null,
      icon: MENU_ICONS[leaf.id] || <LockOutlinedIcon />,
      panel: IMPLEMENTED_PANELS[leaf.id] || null,
    },
  ]),
)

function TabPanel({ children, isActive, noPadding = false, scrollable = false, fill = false }) {
  return (
    <div role="tabpanel" hidden={!isActive} style={{ height: '100%', minHeight: 0 }}>
      {isActive && (
        <Box
          sx={{
            pt: noPadding ? 0 : 1,
            pb: noPadding ? 0 : 2,
            pl: noPadding ? 0 : 1,
            pr: noPadding ? 0 : 2,
            height: '100%',
            minHeight: 0,
            minWidth: 0,
            width: '100%',
            overflowY: fill ? 'hidden' : (scrollable ? 'auto' : 'visible'),
            overflowX: 'hidden',
            boxSizing: 'border-box',
            display: fill ? 'flex' : 'block',
            flexDirection: fill ? 'column' : undefined,
          }}
          tabIndex={scrollable && !fill ? 0 : undefined}
        >
          {fill ? (
            <Box sx={{ flex: '1 1 auto', minHeight: 0, minWidth: 0, width: '100%', display: 'flex', flexDirection: 'column' }}>
              {children}
            </Box>
          ) : children}
        </Box>
      )}
    </div>
  )
}

function ConsoleNav({
  groups,
  expandedGroups,
  activeTab,
  onToggleGroup,
  onSelect,
  fleetVenuePickRequired,
  menuVenueId,
  comfortable = false,
}) {
  return (
    <>
      {fleetVenuePickRequired && !menuVenueId ? <SidebarVenuePrompt /> : null}
      {fleetVenuePickRequired && !menuVenueId ? (
        <Box sx={{ px: 1, pb: 1 }}>
          <HeaderVenueSelect forceVisible />
        </Box>
      ) : null}
      {groups.filter((group) => group.items.some((item) => item.implemented !== false)).map((group, groupIndex, shown) => {
        const items = group.items
        const expanded = expandedGroups.has(group.id)
        const canToggle = items.length > 0
        return (
          <Box key={group.id} data-testid={`menu-group-${group.id}`}>
            <ListItemButton
              onClick={() => canToggle && onToggleGroup(group.id)}
              disabled={!canToggle}
              sx={{
                mx: 1,
                mt: groupIndex === 0 ? 1.5 : 0.5,
                borderRadius: 1,
                py: 0.75,
                minHeight: comfortable ? 48 : undefined,
              }}
              data-testid={`menu-group-toggle-${group.id}`}
              aria-expanded={expanded}
            >
              <ListItemText
                primary={group.label}
                primaryTypographyProps={{
                  variant: 'overline',
                  sx: {
                    color: 'text.secondary',
                    letterSpacing: 1,
                    fontWeight: 700,
                    lineHeight: 1.5,
                  },
                }}
              />
              {canToggle ? (expanded ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />) : null}
            </ListItemButton>
            <Collapse in={expanded} timeout="auto" unmountOnExit>
              <List dense={!comfortable} component="div" role="group" aria-label={group.label} sx={{ pt: 0, pb: 0.5 }}>
                {items.filter((item) => item.implemented !== false).map((item) => {
                  const notImplemented = item.implemented === false
                  const phaseLabel = notImplemented ? item.phase || 'Soon' : null
                  return (
                    <ListItemButton
                      key={item.id}
                      selected={!notImplemented && activeTab === item.id}
                      aria-current={!notImplemented && activeTab === item.id ? 'page' : undefined}
                      disabled={notImplemented}
                      onClick={() => onSelect(item.id)}
                      sx={{ mx: 1, borderRadius: 1, pl: 2.5, minHeight: comfortable ? 48 : undefined }}
                      data-testid={`menu-${item.id}`}
                      data-implemented={notImplemented ? 'false' : 'true'}
                    >
                      <ListItemIcon sx={{ minWidth: 36 }}>
                        {notImplemented ? <LockOutlinedIcon fontSize="small" /> : item.icon}
                      </ListItemIcon>
                      <ListItemText
                        primary={item.label}
                        primaryTypographyProps={notImplemented ? { variant: 'body2', noWrap: true } : undefined}
                      />
                      {phaseLabel && (
                        <Chip
                          size="small"
                          variant="outlined"
                          label={phaseLabel}
                          title={`Coming soon · ${phaseLabel}`}
                          sx={{ height: 18, fontSize: '0.6rem', ml: 0.5 }}
                        />
                      )}
                    </ListItemButton>
                  )
                })}
              </List>
            </Collapse>
            {groupIndex < shown.length - 1 && <Divider sx={{ mt: 0.5 }} />}
          </Box>
        )
      })}
    </>
  )
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('venue')
  const [inviteToken, setInviteToken] = useState(() => captureStaffInvite())

  const handleSessionStarted = useCallback(() => {
    try {
      window.sessionStorage.setItem('bandit.pendingMachineView', '1')
    } catch {
      // Opening the machine view is still handled by the page that started the session.
    }
    window.dispatchEvent(new CustomEvent('bandit:session-started'))
    setActiveTab('venue')
  }, [])

  return (
    <PlayerSessionProvider deviceOnline={false} onSessionStarted={handleSessionStarted}>
      <MediaSelectionProvider>
        <DashboardView
          deviceOnline={null}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          inviteToken={inviteToken}
          onInviteDone={() => setInviteToken('')}
        />
      </MediaSelectionProvider>
    </PlayerSessionProvider>
  )
}

function DashboardView({ deviceOnline, activeTab, setActiveTab, inviteToken, onInviteDone }) {
  const theme = useTheme()
  const mobileNav = useMediaQuery(theme.breakpoints.down('md'), { noSsr: true })
  const [navOpen, setNavOpen] = useState(false)
  // FR-SW-UI-014: in the cloud console nothing is requested until the customer and venue are both set.
  const [scopeReady, setScopeReady] = useState(!isCloudDeployment())
  const markScopeReady = useCallback((ready) => {
    if (isCloudDeployment()) setScopeReady(ready)
  }, [])
  const { accessToken, cloudAuthToken, idToken, user, logout, refreshAccessToken, login } = useAuth()
  const offline = useOfflineSession()
  const { sessionActive } = usePlayerSession()
  const { active: mediaSelectionActive, closeMediaSelection } = useMediaSelection()
  useEffect(() => { clearPageError() }, [activeTab])
  const [treadmillState, setTreadmillState] = useState(null)
  const [safetyActionBusy, setSafetyActionBusy] = useState(false)
  const [safetyStopLatched, setSafetyStopLatched] = useState(false)
  const [safetyStopConfirmOpen, setSafetyStopConfirmOpen] = useState(false)
  const [safetyActionPending, setSafetyActionPending] = useState(null)
  const [expandedGroups, setExpandedGroups] = useState(() => initialExpandedGroupIds())
  const [menuVenueId, setMenuVenueId] = useState('')
  const [menuPolicyProfile, setMenuPolicyProfile] = useState('booking')
  const [dayPass, setDayPass] = useState(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const [headerProfile, setHeaderProfile] = useState(null)
  const [menuMachineCount, setMenuMachineCount] = useState(null)
  const [menuHasRide, setMenuHasRide] = useState(false)
  const staffGroups = useMemo(() => extractGroupsFromUser(user), [user])
  const fleetVenuePickRequired = fleetVenueGated(staffGroups)

  useEffect(() => {
    if (!['theme_park', 'home'].includes(menuPolicyProfile) || !menuVenueId) {
      setDayPass(null)
      return undefined
    }
    let cancel = false
    const load = () => {
      // A home has no queue; its machines say how the day pass stands.
      const read = menuPolicyProfile === 'home'
        ? getVenue(menuVenueId).then((res) => res.data?.venue?.dayPass)
        : getDispatchQueue(menuVenueId).then((res) => res.data?.queue?.dayPass)
      read.then((next) => { if (!cancel) setDayPass(next || null) })
    }
    load()
    const timer = window.setInterval(load, 10000)
    return () => {
      cancel = true
      window.clearInterval(timer)
    }
  }, [menuPolicyProfile, menuVenueId])

  // G-157: a Support Agent's menu gains the customer's read-only pages while access is in use.
  const [supportKind, setSupportKind] = useState(() => getSupportSession()?.kind || '')
  useEffect(() => subscribeSupportSession((session) => setSupportKind(session?.kind || '')), [])

  const visibleMenuGroups = useMemo(() => {
    const keepOrgFleet = user ? keepOrgFleetOnHome(user) : false
    const groups = buildMenuGroups(ITEMS_BY_ID, {
      policyProfile: menuPolicyProfile,
      keepOrgFleet,
      machineCount: menuMachineCount,
    })
    const shaped = user
      ? filterMenuGroups(groups, user, {
        venueId: menuVenueId,
        policyProfile: menuPolicyProfile,
        hasRide: menuHasRide,
      })
      : groups
    if (menuPolicyProfile !== 'home') return shaped
    return shaped.map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        icon: homeMenuIcon(item.id) || item.icon,
      })),
    }))
  }, [user, menuVenueId, menuPolicyProfile, menuMachineCount, menuHasRide, supportKind])

  useEffect(() => {
    if (menuPolicyProfile !== 'home') return
    setExpandedGroups(new Set([MENU_GROUP.ORGANIZATION, MENU_GROUP.VENUE]))
  }, [menuPolicyProfile])
  useEffect(() => {
    const managesStaff = staffGroups.some((group) =>
      group === 'bandit-cloud-admin' || group === 'bandit-account-owner' || group === 'bandit-venue-admin')
    const seesCatalog = Boolean(user && getAllowedMenuIds(user, {
      venueId: menuVenueId,
      policyProfile: menuPolicyProfile,
    }).includes('media-catalog'))
    if (managesStaff || seesCatalog) {
      setExpandedGroups((prev) => {
        if (prev.has(MENU_GROUP.ORGANIZATION)) return prev
        const next = new Set(prev)
        next.add(MENU_GROUP.ORGANIZATION)
        return next
      })
      return
    }
    const onLiveQueue = menuPolicyProfile === 'theme_park' && (activeTab === 'venue' || activeTab === 'live-queue')
    const onReservationDesk = (menuPolicyProfile === 'booking' || !menuPolicyProfile) && (activeTab === 'venue' || activeTab === 'reservations')
    if (!onLiveQueue && !onReservationDesk) return
    setExpandedGroups((prev) => {
      if (!prev.has(MENU_GROUP.ORGANIZATION)) return prev
      const next = new Set(prev)
      next.delete(MENU_GROUP.ORGANIZATION)
      return next
    })
  }, [menuPolicyProfile, activeTab, staffGroups, user, menuVenueId])
  const allItems = useMemo(
    () => visibleMenuGroups.flatMap((group) => group.items),
    [visibleMenuGroups],
  )
  const activeItem = allItems.find((item) => item.id === activeTab) || allItems[0]
  // Each page names itself in the tab title (WCAG 2.4.2) because the page heading is in the content.
  useEffect(() => {
    document.title = activeItem?.label ? `${activeItem.label} · Bandit Arena Console` : 'Bandit Arena Console'
  }, [activeItem?.label])
  const isDeviceTab = false

  const expandGroup = useCallback((groupId) => {
    if (!groupId) return
    setExpandedGroups((prev) => {
      if (prev.has(groupId)) return prev
      const next = new Set(prev)
      next.add(groupId)
      return next
    })
  }, [])

  const toggleGroup = useCallback((groupId) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(groupId)) next.delete(groupId)
      else next.add(groupId)
      return next
    })
  }, [])

  const selectMenuItem = useCallback(
    (itemId) => {
      const item = allItems.find((entry) => entry.id === itemId)
      if (!item || item.implemented === false) return
      if (itemId !== activeTab && !mayLeavePage()) return
      if (mediaSelectionActive) closeMediaSelection()
      setAccountOpen(false)
      const groupId = findGroupIdForItem(visibleMenuGroups, itemId)
      expandGroup(groupId)
      setActiveTab(itemId)
      setNavOpen(false)
    },
    [activeTab, allItems, expandGroup, setActiveTab, visibleMenuGroups, mediaSelectionActive, closeMediaSelection],
  )

  useEffect(() => {
    const onOpenHistory = () => {
      selectMenuItem('sessions')
    }
    const onOpenReservations = () => {
      selectMenuItem('reservations')
    }
    const onOpenMenu = (event) => {
      if (typeof event.detail === 'string') selectMenuItem(event.detail)
    }
    window.addEventListener('bandit:open-session-history', onOpenHistory)
    window.addEventListener('bandit:open-reservations', onOpenReservations)
    window.addEventListener('bandit:open-menu', onOpenMenu)
    return () => {
      window.removeEventListener('bandit:open-session-history', onOpenHistory)
      window.removeEventListener('bandit:open-reservations', onOpenReservations)
      window.removeEventListener('bandit:open-menu', onOpenMenu)
    }
  }, [selectMenuItem])

  // FR-SW-UI-018 / UI-022: land on the primary screen for role + venue mode.
  // Re-run when the selected venue's policy profile changes (e.g. home → My Treadmill).
  const landedFor = useRef('')
  const openScreen = useRef(activeTab)
  openScreen.current = activeTab
  useEffect(() => {
    if (!user || !scopeReady) return
    // Another venue of the same kind keeps the screen that is open.
    const landKey = `${menuVenueId ? 'venue' : ''}:${menuPolicyProfile}`
    if (landedFor.current === landKey) return
    // Admin Center screens belong to the customer, so a change of venue does not close them.
    // A local console lands once before its venue list arrives, and that first landing may still move.
    const settled = isCloudDeployment() ? Boolean(landedFor.current) : landedFor.current.startsWith('venue')
    // Venue Settings stays open too: that is where a venue's type is changed.
    if (settled && (isAdminCenterMenu(openScreen.current) || openScreen.current === 'venue-configuration')) {
      landedFor.current = landKey
      return
    }
    let cancelled = false
    const land = async () => {
      const extras = {}
      if (deriveUserRole(user) === ROLE_ACCOUNT_OWNER) {
        const result = await getOnboardingChecklist()
        extras.onboardingComplete = result.data?.complete === true
      }
      if (cancelled) return
      landedFor.current = landKey
      const id = landingMenuId(user, {
        ...extras,
        venueId: menuVenueId,
        policyProfile: menuPolicyProfile,
      })
      if (id && id !== 'dashboard') selectMenuItem(id)
    }
    land()
    return () => { cancelled = true }
  }, [user, selectMenuItem, menuVenueId, menuPolicyProfile, scopeReady])

  useEffect(() => {
    if (allItems.some((item) => item.id === activeTab)) return
    const firstLive = allItems.find((item) => item.implemented !== false)
    setActiveTab(firstLive?.id || allItems[0]?.id || 'venue')
  }, [allItems, activeTab, setActiveTab])

  useEffect(() => {
    const groupId = findGroupIdForItem(visibleMenuGroups, activeTab)
    expandGroup(groupId)
  }, [activeTab, visibleMenuGroups, expandGroup])

  // Device chrome (status band, Safety Stop) is for roles that hold a Local Device menu.
  const showDeviceChrome = user ? canOperateDevice(user) : true
  const isSafetyStopState = treadmillState === 3
  const isOperatingState = treadmillState === 2
  // Safety Start is only a resume after e-stop during an active player session.
  // USER_STANDBY uses the player Start control; offering Safety Start here leaves
  // the button stuck on "Starting..." because the belt never enters OPERATING.
  const showSafetyStart = sessionActive && (safetyStopLatched || isSafetyStopState)
  const isSafetyControlBusy = safetyActionBusy || safetyActionPending !== null
  const canSafetyStop = !isSafetyControlBusy && isOperatingState && deviceOnline
  const canSafetyStart = !isSafetyControlBusy && showSafetyStart && deviceOnline

  useEffect(() => {
    if (accessToken) {
      setAuthToken(accessToken)
      setCloudAuthToken(cloudAuthToken || accessToken)
    } else {
      clearAuthToken()
      clearCloudAuthToken()
    }
  }, [accessToken, cloudAuthToken])

  useEffect(() => {
    if (isCloudDeployment()) {
      // Prefer JWT custom:operatorId; Alpha staff tokens often omit it → demo operator.
      const fromToken = readOperatorIdFromJwt(idToken || cloudAuthToken)
      setCloudOperatorId(fromToken || 'operator-demo-001')
      return undefined
    }

    let cancelled = false
    getAuthInfo().then(({ data }) => {
      if (!cancelled && data?.operatorId) {
        setCloudOperatorId(data.operatorId)
      }
    })
    return () => {
      cancelled = true
    }
  }, [idToken, cloudAuthToken])

  useEffect(() => {
    setRefreshCallback(refreshAccessToken)
    setLoginCallback(login)
    setCloudRefreshCallback(refreshAccessToken)
    setCloudLoginCallback(login)
    return () => {
      setRefreshCallback(null)
      setLoginCallback(null)
      setCloudRefreshCallback(null)
      setCloudLoginCallback(null)
    }
  }, [refreshAccessToken, login])

  useEffect(() => {
    if (offline || !accessToken) return undefined
    const exp = jwtExpiryMs(accessToken)
    if (exp === null) return undefined
    let cancelled = false
    const timer = window.setTimeout(() => {
      recoverExpiredSession({
        status: 401,
        alreadyRetried: false,
        refresh: refreshAccessToken,
        signedIn: () => Boolean(accessToken),
        expired: () => true,
      }).then((decision) => {
        // Timer path: refresh keeps the session; anything else returns to sign-in.
        if (!cancelled && decision !== 'retry') login()
      })
    }, Math.max(0, exp - Date.now()))
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [accessToken, offline, refreshAccessToken, login])

  useEffect(() => {
    if (offline || !accessToken) return undefined
    let cancelled = false
    const look = () => {
      getMyProfile().then((result) => {
        if (cancelled || result.error) return
        const next = result.data?.profile
        const generation = next?.sessionGeneration
        if (staffSessionIsStale(generation)) login()
        else if (next) setHeaderProfile(next)
      })
    }
    look()
    const timer = window.setInterval(look, 30000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [accessToken, offline, login])

  useEffect(() => {
    const onProfile = (event) => {
      if (event.detail) setHeaderProfile(event.detail)
    }
    window.addEventListener('bandit:profile-updated', onProfile)
    return () => window.removeEventListener('bandit:profile-updated', onProfile)
  }, [])

  useEffect(() => {
    if (!deviceOnline) {
      return undefined
    }

    let mounted = true
    const fetchTreadmillState = async () => {
      const { data, noContent } = await getTelemetryCurrent()
      if (!mounted || noContent || !data?.tread) {
        return
      }
      const state = data.tread.state
      setTreadmillState(state)
      if (state === 3) {
        setSafetyStopLatched(true)
        if (safetyActionPending === 'stop') setSafetyActionPending(null)
      }
      if (state === 2) {
        setSafetyStopLatched(false)
        if (safetyActionPending === 'start') setSafetyActionPending(null)
      }
      if (state === 5 || state === 0) {
        setSafetyStopLatched(false)
        if (safetyActionPending === 'start') setSafetyActionPending(null)
      }
    }

    fetchTreadmillState()
    const interval = setInterval(fetchTreadmillState, 500)
    return () => {
      mounted = false
      clearInterval(interval)
    }
  }, [safetyActionPending, deviceOnline])

  const handleSafetyStop = async () => {
    if (!canSafetyStop) return
    setSafetyStopConfirmOpen(false)
    setSafetyActionBusy(true)
    const { error } = await triggerSafetyStop()
    if (!error) {
      setSafetyStopLatched(true)
      setSafetyActionPending('stop')
    } else {
      setSafetyActionPending(null)
    }
    setSafetyActionBusy(false)
  }

  const handleSafetyStart = async () => {
    if (!canSafetyStart) return
    setSafetyActionBusy(true)
    const { error } = await triggerSafetyStart()
    if (!error) {
      setSafetyActionPending('start')
    } else {
      setSafetyActionPending(null)
    }
    setSafetyActionBusy(false)
  }

  const safetyButtonColor = showSafetyStart ? 'success' : 'error'
  const safetyButtonIcon = showSafetyStart ? <PlayCircleFilledWhiteIcon /> : <StopCircleIcon />
  const safetyButtonDisabled = showSafetyStart ? !canSafetyStart : !canSafetyStop
  let safetyButtonLabel = showSafetyStart ? 'Start' : 'Safety Stop'
  if (safetyActionBusy) {
    safetyButtonLabel = showSafetyStart ? 'Starting...' : 'Stopping...'
  } else if (safetyActionPending === 'stop') {
    safetyButtonLabel = 'Stopping...'
  } else if (safetyActionPending === 'start') {
    safetyButtonLabel = 'Starting...'
  }

  const handleSafetyAction = showSafetyStart
    ? handleSafetyStart
    : () => {
      if (!canSafetyStop) return
      setSafetyStopConfirmOpen(true)
    }

  return (
    <VenueProvider
      username={user?.username}
      groups={staffGroups}
      deviceOnline={deviceOnline === true}
    >
    <ConsoleChrome
      adminCenter={isAdminCenterMenu(activeTab)}
      onOpenAccounts={() => selectMenuItem('accounts')}
    >
    <VenueScopeSync onVenueId={setMenuVenueId} onPolicyProfile={setMenuPolicyProfile} onMachineCount={setMenuMachineCount} onRide={setMenuHasRide} onReady={markScopeReady} />
    <Box sx={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', ...SHELL_HEIGHT }}>
      <AppBar position="static" elevation={0} sx={{ flexShrink: 0 }}>
        <Toolbar
          sx={{
            gap: { xs: 0.75, md: 1 },
            minHeight: { xs: 56, md: 64 },
            pl: { xs: 1, md: 2 },
            pr: { xs: 1.5, md: 3 },
            flexWrap: 'wrap',
          }}
        >
          <IconButton
            color="inherit"
            edge="start"
            aria-label="Open menu"
            aria-controls="console-nav"
            aria-expanded={navOpen}
            onClick={() => setNavOpen(true)}
            data-testid="console-nav-toggle"
            sx={{
              display: { xs: 'inline-flex', md: 'none' },
              width: 44,
              height: 44,
              mr: 0.25,
              flexShrink: 0,
            }}
          >
            <MenuIcon />
          </IconButton>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, lg: 2 }, flexGrow: { xs: 1, md: 0 }, minWidth: 0 }}>
            <Box
              component="img"
              src="/BanditLogo.svg"
              alt="Bandit Logo"
              sx={{ height: { xs: 36, md: 48 }, width: 'auto', flexShrink: 0 }}
            />
            <Typography
              variant="h4"
              component="div"
              sx={{
                fontWeight: 600,
                fontFamily: '"Montserrat", sans-serif',
                letterSpacing: '1px',
                textShadow: '2px 2px 4px rgba(0, 0, 0, 0.5)',
                whiteSpace: 'nowrap',
                display: { xs: 'none', xl: 'block' },
                fontSize: { xl: '1.5rem' },
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              BANDIT ARENA
            </Typography>
          </Box>
          <Box sx={{ flexGrow: 1, minWidth: 0 }} />
          {user && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0, minWidth: 0 }}>
              {dayPass?.label ? (
                <Chip
                  size="small"
                  color={dayPass.tone === 'success' ? 'success' : (dayPass.tone === 'warning' ? 'warning' : 'error')}
                  // A narrow header keeps the first words, and the rest is read out and shown on hover.
                  label={(
                    <>
                      {dayPass.label.split(' · ')[0]}
                      <Box component="span" sx={{ display: { xs: 'none', lg: 'inline' } }}>{dayPass.label.slice(dayPass.label.split(' · ')[0].length)}</Box>
                    </>
                  )}
                  title={dayPass.label}
                  data-testid="header-day-pass"
                  sx={{ fontWeight: 700, flexShrink: 0 }}
                />
              ) : null}
              {deviceOnline === false && (
                <Chip
                  size="small"
                  color="default"
                  variant="outlined"
                  label="Local offline"
                  data-testid="header-local-offline"
                  sx={{ opacity: 0.9, flexShrink: 0, display: { xs: 'none', lg: 'inline-flex' } }}
                />
              )}
              {showDeviceChrome && (
                <Button
                  variant="contained"
                  color={safetyButtonColor}
                  size="small"
                  startIcon={isSafetyControlBusy ? <CircularProgress size={14} color="inherit" /> : safetyButtonIcon}
                  onClick={handleSafetyAction}
                  disabled={safetyButtonDisabled}
                  data-testid="safety-control"
                  // The stop control never wraps or shrinks, at any width (tablet included).
                  sx={{ borderRadius: 999, px: 1.5, fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}
                >
                  {safetyButtonLabel}
                </Button>
              )}
              <Link
                component="button"
                type="button"
                underline="always"
                color="inherit"
                data-testid="header-my-profile"
                onClick={() => { if (mayLeavePage()) setAccountOpen(true) }}
                sx={{
                  opacity: 0.95,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 1,
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  lineHeight: 1.4,
                  minWidth: 0,
                  flexShrink: 0,
                }}
              >
                <ProfileAvatar
                  size={32}
                  src={headerProfile?.avatarThumbnailUrl || headerProfile?.avatarStandardUrl || ''}
                  name={headerProfile?.name}
                  username={user.username}
                  testId="header-avatar"
                />
                <Box
                  component="span"
                  sx={{
                    display: { xs: 'none', lg: 'inline' },
                    maxWidth: 120,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {user.username}
                </Box>
              </Link>
              <Button
                color="inherit"
                size="small"
                startIcon={<LogoutIcon />}
                onClick={logout}
                data-testid="sign-out"
                sx={{ whiteSpace: 'nowrap', flexShrink: 0, mr: 0.5 }}
              >
                Sign-out
              </Button>
            </Box>
          )}
        </Toolbar>
        {isCloudDeployment() ? (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              px: { xs: 1, md: 2 },
              pb: 1,
              minWidth: 0,
            }}
          >
            <HeaderScopeControl staffGroups={staffGroups} />
          </Box>
        ) : null}
      </AppBar>
      {showDeviceChrome && deviceOnline === true && isSafetyStopState && (
        // A stopped belt is the highest-stakes state: say so across the full width, in words.
        <Box
          role="alert"
          data-testid="safety-stop-banner"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            px: 3,
            py: 1.25,
            flexShrink: 0,
            backgroundColor: '#b71c1c',
            color: '#ffffff',
          }}
        >
          <StopCircleIcon />
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800, letterSpacing: '0.04em' }}>SAFETY STOP — the belt is stopped</Typography>
            <Typography variant="body2">
              {sessionActive
                ? 'Check on the Player, then press Start in the header to resume the session.'
                : 'No Player session is running. Start a session when the Player is ready.'}
            </Typography>
          </Box>
        </Box>
      )}
      <PageErrorBanner />
      <SupportSessionBanner />

      {showDeviceChrome && <DeviceStatusBand deviceOnline={deviceOnline === true} />}

      <Box sx={{ display: 'flex', flex: 1, minHeight: 0, minWidth: 0 }}>
        {mobileNav ? (
          <Drawer
            variant="temporary"
            anchor="left"
            open={navOpen}
            onClose={() => setNavOpen(false)}
            ModalProps={{ keepMounted: false }}
            PaperProps={{
              id: 'console-nav',
              component: 'nav',
              'aria-label': 'Console',
              sx: {
                width: 'min(20rem, calc(100vw - 3rem))',
                maxWidth: '100%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                bgcolor: 'background.paper',
                backgroundImage: 'none',
              },
            }}
          >
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                pl: 2,
                pr: 0.5,
                minHeight: 56,
                flexShrink: 0,
              }}
            >
              <Typography component="h2" sx={{ fontWeight: 700, fontSize: '1rem' }}>
                Menu
              </Typography>
              <IconButton
                aria-label="Close menu"
                onClick={() => setNavOpen(false)}
                data-testid="console-nav-close"
                sx={{ width: 44, height: 44 }}
              >
                <CloseIcon />
              </IconButton>
            </Box>
            <Divider />
            <Box sx={{ overflowY: 'auto', flex: 1, minHeight: 0 }}>
              <ConsoleNav
                groups={visibleMenuGroups}
                expandedGroups={expandedGroups}
                activeTab={activeTab}
                onToggleGroup={toggleGroup}
                onSelect={selectMenuItem}
                fleetVenuePickRequired={fleetVenuePickRequired}
                menuVenueId={menuVenueId}
                comfortable
              />
            </Box>
          </Drawer>
        ) : (
          <Box
            component="nav"
            id="console-nav"
            aria-label="Console"
            sx={{
              borderRight: 1,
              borderColor: 'divider',
              backgroundColor: 'background.paper',
              ...NAV_RAIL_SX,
              overflowY: 'auto',
              overflowX: 'hidden',
            }}
          >
            <ConsoleNav
              groups={visibleMenuGroups}
              expandedGroups={expandedGroups}
              activeTab={activeTab}
              onToggleGroup={toggleGroup}
              onSelect={selectMenuItem}
              fleetVenuePickRequired={fleetVenuePickRequired}
              menuVenueId={menuVenueId}
            />
          </Box>
        )}

        <Box component="main" id="main" sx={{ ...MAIN_STAGE_SX, py: 0 }}>
          <Typography component="h1" sx={visuallyHidden}>Bandit Arena Console</Typography>
          <TabPanel
            isActive
            noPadding={
              mediaSelectionActive
              || activeItem?.id === 'dashboard'
              || (menuPolicyProfile === 'home' && activeItem?.id === 'venue')
            }
            scrollable={
              !mediaSelectionActive
              && activeItem?.id !== 'dashboard'
              && !(menuPolicyProfile === 'home' && activeItem?.id === 'venue')
            }
            fill={
              mediaSelectionActive
              || (menuPolicyProfile === 'home' && activeItem?.id === 'venue')
            }
          >
            <ConsoleErrorBoundary key={mediaSelectionActive ? 'media-selection' : (activeItem?.id || 'panel')}>
              {accountOpen ? (
                <MyProfilePage onBack={() => setAccountOpen(false)} />
              ) : mediaSelectionActive ? (
                <MediaSelectionFlow />
              ) : isDeviceTab && deviceOnline === false ? (
                <DeviceOfflinePanel />
              ) : inviteToken ? (
                <AcceptStaffInvite token={inviteToken} onDone={onInviteDone} />
              ) : (
                <VenueScopedPanel everyCustomer={activeItem?.id === 'accounts'}>
                  {typeof activeItem?.panel === 'function'
                    ? activeItem.panel({ treadmillState })
                    : (
                      <Typography color="text.secondary" data-testid="page-coming-soon">
                        This page is not built yet.
                      </Typography>
                    )}
                </VenueScopedPanel>
              )}
            </ConsoleErrorBoundary>
          </TabPanel>
        </Box>
      </Box>

      <Box
        component="footer"
        data-testid="console-footer"
        sx={{
          py: { xs: 1, md: 1.5 },
          px: 2,
          flexShrink: 0,
          backgroundColor: 'background.paper',
          borderTop: 1,
          borderColor: 'divider',
        }}
      >
        <Typography variant="body2" color="text.secondary" align="center">
          Bandit VR Treadmill System © {new Date().getFullYear()}
        </Typography>
      </Box>
      <SafetyStopConfirmDialog
        open={safetyStopConfirmOpen}
        scope="machine"
        targetLabel="this machine"
        confirming={safetyActionBusy}
        onCancel={() => setSafetyStopConfirmOpen(false)}
        onConfirm={handleSafetyStop}
      />
    </Box>
    </ConsoleChrome>
    </VenueProvider>
  )
}

function homeMenuIcon(id) {
  if (id === 'venue') return <PlaceIcon />
  if (id === 'venue-machines') return <DevicesIcon />
  if (id === 'users') return <GroupIcon />
  if (id === 'incidents') return <AssignmentLateIcon />
  if (id === 'venue-configuration') return <SettingsIcon />
  if (id === 'usage') return <DashboardIcon />
  if (id === 'onboarding') return <PersonIcon />
  if (id === 'billing') return <BadgeIcon />
  return null
}

function VenueHomeOrDashboard() {
  const venueCtx = useVenue()
  const home = venueCtx?.venue?.policyProfile === 'home' || venueCtx?.venue?.siteKind === 'home'
  return home ? <HomeTreadmillPage /> : <VenueDashboardPage />
}

/**
 * A change of customer or venue opens the page afresh, so it never mixes two scopes. The screen that lists
 * every customer does not depend on the open one, and keeps its place.
 */
function VenueScopedPanel({ everyCustomer = false, children }) {
  const venueCtx = useVenue()
  if (isCloudDeployment() && !venueCtx?.ready) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }} data-testid="scope-loading">
        <CircularProgress aria-label="Opening your venue" />
      </Box>
    )
  }
  return (
    <Box
      key={everyCustomer ? 'every-customer' : `${venueCtx?.operatorId || 'home'}:${venueCtx?.venueId || 'venue'}`}
      sx={{ height: '100%', minHeight: 0, minWidth: 0, width: '100%', display: 'flex', flexDirection: 'column' }}
    >
      {children}
    </Box>
  )
}

function readOperatorIdFromJwt(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return null
  }
  try {
    const [, payloadB64] = token.split('.')
    const json = atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/'))
    const payload = JSON.parse(json)
    const operatorId = payload['custom:operatorId'] || payload['custom:operator_id'] || payload.operatorId
    return typeof operatorId === 'string' && operatorId.trim() ? operatorId.trim() : null
  } catch {
    return null
  }
}
