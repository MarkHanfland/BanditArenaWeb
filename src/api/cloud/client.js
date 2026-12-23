import axios from 'axios'

import { attachSessionRecovery, sessionNeedsSignIn } from '../../auth/expiredSession'

import { getCloudApiBaseUrl } from '../../config/runtime'

import { isE2eAuthBypass } from '../../auth/e2eAuth'
import { IMPERSONATION_HEADER, SUPPORT_ACCESS_HEADER, supportHeadersFor } from './supportSession'



const cloudApi = axios.create({

  baseURL: getCloudApiBaseUrl(),

  timeout: 20000,

})



let _authToken = null
let _operatorId = null
let _refreshCallback = null
let _loginCallback = null



export function setCloudAuthToken(token) {

  _authToken = token

  if (token) {

    cloudApi.defaults.headers.common.Authorization = `Bearer ${token}`

  } else {

    delete cloudApi.defaults.headers.common.Authorization

  }

}



/** Kept for callers; the cloud takes the tenant from the token, never a header (FR-SW-AUTH-010). */

export function setCloudOperatorId(operatorId) {

  _operatorId = operatorId || null

}



/**

 * FR-SW-AUTH-011 scope switcher: a staff member bound in several tenants picks one. The cloud

 * checks the binding and answers 404 for a tenant the caller is not bound to.

 */

let _activeTenant = null



export function setActiveTenant(operatorId) {

  _activeTenant = operatorId || null

}



/**

 * Which operator account each opened venue is in. A page that is still loading when the console moves to

 * another customer keeps asking about its own venue, so that request goes to the venue's own account.

 */

const _venueTenant = new Map()



export function setAccountVenues(operatorId, venueIds) {

  for (const venueId of venueIds) _venueTenant.set(venueId, operatorId || null)

}



export function forgetAccountVenues() {

  _venueTenant.clear()

}



function tenantFor(config) {

  if (config.tenant !== undefined) return config.tenant

  const inPath = /^\/venues\/([^/?]+)/.exec(config.url || '')

  const venueId = inPath ? decodeURIComponent(inPath[1]) : config.params?.venueId

  return _venueTenant.has(venueId) ? _venueTenant.get(venueId) : _activeTenant

}



export function getActiveTenant() {

  return _activeTenant

}



export function clearCloudAuthToken() {

  _authToken = null

  delete cloudApi.defaults.headers.common.Authorization

}



export function setCloudRefreshCallback(fn) {

  _refreshCallback = fn

}



export function setCloudLoginCallback(fn) {

  _loginCallback = fn

}



cloudApi.interceptors.request.use((config) => {

  if (_authToken) {

    config.headers.Authorization = `Bearer ${_authToken}`

  } else if (isE2eAuthBypass()) {

    delete config.headers.Authorization

  }

  // One call may name its own operator account (null for the caller's own), so it can be read or changed
  // without moving the whole console to it.
  const tenant = tenantFor(config)

  if (tenant) {

    config.headers['x-bandit-tenant'] = tenant

  } else {

    delete config.headers['x-bandit-tenant']

  }

  // G-157: impersonation and support access each travel as a header (supportSession.js).
  delete config.headers[IMPERSONATION_HEADER]
  delete config.headers[SUPPORT_ACCESS_HEADER]
  Object.assign(config.headers, supportHeadersFor(tenant))

  // TR-OBS-002: one W3C trace per request; the cloud returns its id as correlationId.

  config.headers.traceparent = newTraceparent()

  return config

})



attachSessionRecovery(cloudApi, {

  refresh: () => (_refreshCallback ? _refreshCallback() : false),

  signedIn: () => Boolean(_authToken),

  expired: () => sessionNeedsSignIn(_authToken),

  onSignIn: () => {

    clearCloudAuthToken()

    if (_loginCallback) _loginCallback()

  },

  applyAuthorization: (config) => {

    config.headers.Authorization = `Bearer ${_authToken}`

  },

})



export default cloudApi



function newTraceparent() {

  const hex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('')

  return `00-${hex(16)}-${hex(8)}-01`

}

/** TR-OBS-002: the correlation id of a failed call, from the body, header, or our traceparent. */

export function correlationIdOf(error) {

  const fromBody = error.response?.data?.correlationId

  const fromHeader = error.response?.headers?.['x-correlation-id']

  const sent = String(error.config?.headers?.traceparent || '').split('-')[1]

  return fromBody || fromHeader || sent || null

}

async function request(promiseFactory) {

  try {

    const response = await promiseFactory()

    return { data: response.data, error: null }

  } catch (error) {

    const message = error.response?.data?.message || error.response?.data?.error || error.message

    const correlationId = correlationIdOf(error)

    return {

      data: null,

      // TR-OBS-002: every console error shows "Reference: <id>" for support lookup.

      error: correlationId ? `${message} Reference: ${correlationId}` : message,

      code: error.response?.data?.code || null,

      details: error.response?.data || null,

      correlationId,

    }

  }

}



/** FR-SW-AUTH-011: the caller's role bindings and tenants, for the scope switcher. */

/** `tenant` runs one call in a named operator account: an operatorId, or null for the caller's own. */
const inAccount = (options) => (options?.tenant === undefined ? undefined : { tenant: options.tenant })

export async function getMyRoleBindings(options) {

  return request(() => cloudApi.get('/role-bindings/me', inAccount(options)))

}



export async function getOperatorMe() {

  return request(() => cloudApi.get('/operators/me'))

}



export async function getPublicEnrollment() {

  return request(() => cloudApi.get('/platform/public-enrollment'))

}



export async function setPublicEnrollment(enabled) {

  return request(() => cloudApi.put('/platform/public-enrollment', { enabled }))

}



export async function listUsers() {
  // Household roster poll: gateway blips must not Cognito-refresh or raise the page banner.
  return request(() => cloudApi.get('/users', { gatewaySignIn: false, reportPageError: false }))
}



export async function createUser(payload) {

  return request(() => cloudApi.post('/users', payload))

}



export async function getUser(userId) {

  return request(() => cloudApi.get(`/users/${userId}`))

}



export async function listUserSessions(userId) {

  return request(() => cloudApi.get(`/users/${userId}/sessions`))

}



export async function checkEntitlement(payload) {

  return request(() => cloudApi.post('/entitlements/check', payload))

}



export async function listMedia() {

  return request(() => cloudApi.get('/media'))

}

/** Public browse catalog for booking / media selection (titles + rating aggregates). */
export async function listBrowseExperiences() {
  return request(() => cloudApi.get('/booking/experiences'))
}

/** Verified session reviews for a title (newest 30, no player identity). */
export async function listMediaReviews(mediaId) {
  return request(() => cloudApi.get(
    `/booking/experiences/${encodeURIComponent(mediaId)}/reviews`,
  ))
}



export async function publishMedia(payload) {

  return request(() => cloudApi.post('/media', payload))

}



export async function updateMedia(mediaId, payload) {

  return request(() => cloudApi.patch(`/media/${mediaId}`, payload))

}

export async function patchMediaStatus(mediaId, catalogStatus) {
  return request(() => cloudApi.patch(`/media/${encodeURIComponent(mediaId)}/status`, { catalogStatus }))
}

export async function putFeaturedMedia(venueId, mediaIds) {
  return request(() => cloudApi.put(
    `/venues/${encodeURIComponent(venueId)}/featured-media`,
    { mediaIds },
  ))
}



export async function deleteMedia(mediaId) {

  return request(() => cloudApi.delete(`/media/${mediaId}`))

}



export async function unpublishMedia(mediaId) {

  return request(() => cloudApi.post(`/media/${mediaId}/unpublish`))

}



export async function republishMedia(mediaId, payload = {}) {

  return request(() => cloudApi.post(`/media/${mediaId}/publish`, payload))

}



export async function createMediaAssetUploadToken(mediaId, payload) {

  return request(() => cloudApi.post(`/media/${mediaId}/asset-upload-token`, payload))

}



export async function createContentUploadToken(mediaId, payload = {}) {

  return request(() => cloudApi.post(`/media/${mediaId}/upload-token`, payload))

}



export async function getRoyaltyReport(query = {}) {

  const params = new URLSearchParams()

  if (query.from) params.set('from', query.from)

  if (query.to) params.set('to', query.to)

  if (query.period) params.set('period', query.period)

  const qs = params.toString()

  return request(() => cloudApi.get(`/media/royalties${qs ? `?${qs}` : ''}`))

}



export async function listProducts() {

  return request(() => cloudApi.get('/products'))

}



export async function listProductInstances() {

  return request(() => cloudApi.get('/product-instances'))

}



export async function registerProductInstance(payload) {

  return request(() => cloudApi.post('/product-instances', payload))

}



export async function provisionDevice(payload) {

  return request(() => cloudApi.post('/devices/provision', payload))

}



export async function activateDevice(deviceId, payload = {}) {

  return request(() => cloudApi.post(`/devices/${deviceId}/activate`, payload))

}



export async function decommissionDevice(deviceId, payload = {}) {

  return request(() => cloudApi.post(`/devices/${deviceId}/decommission`, payload))

}



export async function transferDevice(deviceId, payload = {}) {

  return request(() => cloudApi.post(`/devices/${deviceId}/transfer`, payload))

}



export async function getModelInventoryPreset(productId) {

  return request(() => cloudApi.get(`/products/${productId}/inventory-preset`))

}



export async function getDeviceInventory(deviceId) {

  return request(() => cloudApi.get(`/devices/${deviceId}/inventory`))

}



export async function listDeviceMaintenance(deviceId) {

  return request(() => cloudApi.get(`/devices/${deviceId}/maintenance`))

}



export async function createDeviceMaintenance(deviceId, payload) {

  return request(() => cloudApi.post(`/devices/${deviceId}/maintenance`, payload))

}



export async function getProductComponents(productId) {

  return request(() => cloudApi.get(`/products/${productId}/components`))

}



export async function closeSession(sessionId, payload = {}) {
  return request(() => cloudApi.post(`/sessions/${sessionId}/close`, payload))
}

export async function switchSessionTitle(sessionId, payload = {}) {
  return request(() => cloudApi.post(`/sessions/${sessionId}/title`, payload))
}

export async function getSession(sessionId) {
  // Machine dashboard enrichment: a slow/missing timeline must not Cognito sign-out.
  return request(() => cloudApi.get(`/sessions/${sessionId}`, { gatewaySignIn: false }))
}

export async function getSessionMetrics(sessionId) {
  return request(() => cloudApi.get(`/sessions/${sessionId}/metrics`))
}

export async function getSessionSafetyEvents(sessionId) {
  return request(() => cloudApi.get(`/sessions/${sessionId}/safety-events`))
}

export async function getSessionTimeline(sessionId, options = {}) {
  // Polled by DashboardStatusBar / UserTab; compact skips dense speed series (API 502s).
  // Gateway timeouts stay signed in.
  const params = options.compact === false ? undefined : { view: 'compact' }
  return request(() => cloudApi.get(`/sessions/${sessionId}/timeline`, {
    params,
    gatewaySignIn: false,
  }))
}

export async function exportSession(sessionId, format = 'json') {
  return request(() => cloudApi.get(`/sessions/${sessionId}/export`, { params: { format } }))
}

export async function listSessions(params = {}) {
  const qs = new URLSearchParams()
  for (const key of ['userId', 'venueId', 'instanceId', 'from', 'to', 'limit', 'cursor']) {
    if (params[key] != null && params[key] !== '') qs.set(key, String(params[key]))
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return request(() => cloudApi.get(`/sessions${suffix}`))
}

export async function listOperationalLogs(params = {}) {
  const qs = new URLSearchParams()
  for (const key of ['severity', 'from', 'to', 'route', 'q', 'correlationId']) {
    if (params[key] != null && params[key] !== '') qs.set(key, String(params[key]))
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return request(() => cloudApi.get(`/ops/logs${suffix}`))
}

export async function listPlatformIncidents(params = {}) {
  const qs = new URLSearchParams()
  for (const key of ['status', 'operatorId']) {
    if (params[key] != null && params[key] !== '') qs.set(key, String(params[key]))
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return request(() => cloudApi.get(`/ops/incidents${suffix}`))
}

export async function acknowledgePlatformIncident(incidentId, payload = {}) {
  return request(() => cloudApi.post(`/ops/incidents/${incidentId}/ack`, payload))
}

export async function checkUpdates(params) {

  return request(() => cloudApi.get('/updates/check', { params }))

}



export async function listLicenses() {

  return request(() => cloudApi.get('/licenses'))

}



export async function issueLicense(payload) {

  return request(() => cloudApi.post('/licenses', payload))

}



export async function assignLicense(licenseId, payload) {

  return request(() => cloudApi.post(`/licenses/${licenseId}/assign`, payload))

}



export async function revokeLicense(licenseId, payload = {}) {

  return request(() => cloudApi.post(`/licenses/${licenseId}/revoke`, payload))

}



export async function checkDeviceEntitlement(deviceId, payload = {}) {

  return request(() => cloudApi.post(`/devices/${deviceId}/entitlements/check`, payload))

}



export async function createUpdateDownloadToken(payload) {

  return request(() => cloudApi.post('/updates/download-token', payload))

}



export async function acknowledgeUpdate(payload) {

  return request(() => cloudApi.post('/updates/ack', payload))

}



export async function queueEmergencyPatch(payload) {

  return request(() => cloudApi.post('/updates/emergency-patch', payload))

}



export async function pushFirmware(payload) {

  return request(() => cloudApi.post('/admin/firmware-push', payload))

}



export async function listReservations() {

  return request(() => cloudApi.get('/reservations'))

}



export async function getVenueAvailability(venueId, date) {

  return request(() => cloudApi.get(`/venues/${encodeURIComponent(venueId)}/availability`, { params: { date } }))

}

/** Titles in this venue's library. Front Desk reads this; the tenant media list needs a venue admin. */
export async function listVenueMediaLibrary(venueId, params = {}) {
  return request(() => cloudApi.get(`/venues/${encodeURIComponent(venueId)}/media-library`, {
    params: {
      ...(params.deviceId ? { deviceId: params.deviceId } : {}),
      ...(params.audience ? { audience: params.audience } : {}),
    },
  }))
}

/** Patch VenueMedia menu controls (enabled, pin, price). */
export async function addVenueMedia(venueId, mediaId, payload = {}) {
  return request(() => cloudApi.put(
    `/venues/${encodeURIComponent(venueId)}/media-library/${encodeURIComponent(mediaId)}`,
    payload,
  ))
}

/** Replace the venues permitted to run a title. One audit record on success. */
export async function putMediaVenues(orgId, mediaId, venueIds) {
  return request(() => cloudApi.put(
    `/orgs/${encodeURIComponent(orgId)}/media/${encodeURIComponent(mediaId)}/venues`,
    { venueIds },
  ))
}

export async function patchVenueMediaLibrary(venueId, mediaId, payload) {
  return request(() => cloudApi.patch(
    `/venues/${encodeURIComponent(venueId)}/media-library/${encodeURIComponent(mediaId)}`,
    payload,
  ))
}



export async function listPlayGroups() {

  return request(() => cloudApi.get('/play-groups'))

}



export async function createGroupInvitation(groupId, payload) {
  return request(() => cloudApi.post(`/play-groups/${encodeURIComponent(groupId)}/invitations`, payload))
}

export async function bookPlayGroup(groupId, payload) {

  return request(() => cloudApi.post(`/play-groups/${encodeURIComponent(groupId)}/book`, payload))

}



export async function bookReservation(payload) {

  return request(() => cloudApi.post('/reservations', payload))

}

/** Point the lobby tablet at this reservation. Returns the tablet link and the guest's prep link. */
export async function sendLobbyHandoff(venueId, payload = {}) {
  return request(() => cloudApi.post(`/venues/${encodeURIComponent(venueId)}/lobby-handoff`, payload))
}



export async function createReservationSlot(payload) {

  return request(() => cloudApi.post('/reservations/slots', payload))

}



export async function cancelReservation(slotId, payload = {}) {

  return request(() => cloudApi.post(`/reservations/${slotId}/cancel`, payload))

}



export async function checkInReservation(slotId, payload = {}) {

  return request(() => cloudApi.post(`/reservations/${slotId}/check-in`, payload))

}

/** The front desk scans a Player's session pass (or types its code). The cloud checks in the reservation it names. */
export async function redeemSessionPass(payload) {
  return request(() => cloudApi.post('/session-passes/redeem', { payload }))
}



export async function markReservationNoShow(slotId, payload = {}) {

  return request(() => cloudApi.post(`/reservations/${slotId}/no-show`, payload))

}



export async function sendNotification(payload) {

  return request(() => cloudApi.post('/notifications/send', payload))

}



export async function listNotifications(params = {}) {

  const qs = new URLSearchParams()

  if (params.userId) qs.set('userId', params.userId)

  if (params.status) qs.set('status', params.status)

  if (params.channel) qs.set('channel', params.channel)

  const suffix = qs.toString() ? `?${qs.toString()}` : ''

  return request(() => cloudApi.get(`/notifications${suffix}`))

}



export async function listAlerts(params = {}) {

  const qs = new URLSearchParams()

  if (params.status) qs.set('status', params.status)

  const suffix = qs.toString() ? `?${qs.toString()}` : ''

  return request(() => cloudApi.get(`/alerts${suffix}`))

}



export async function acknowledgeAlert(alertId, payload = {}) {

  return request(() => cloudApi.post(`/alerts/${alertId}/ack`, payload))

}



export async function listAlertRules() {

  return request(() => cloudApi.get('/alert-rules'))

}



export async function getAnalyticsSummary(params = {}) {

  return request(() => cloudApi.get('/analytics/summary', { params }))

}



export async function getFleetAnalytics(params = {}) {

  return request(() => cloudApi.get('/analytics/fleet', { params }))

}



export async function getPlayerAnalytics(userId, params = {}) {

  return request(() => cloudApi.get(`/analytics/players/${userId}`, { params }))

}



export async function updateEnrollmentState(userId, payload) {

  return request(() => cloudApi.patch(`/users/${userId}/enrollment`, payload))

}



export async function getVenue(venueId) {
  return request(() => cloudApi.get(`/venues/${encodeURIComponent(venueId)}`))
}

export async function listVenues(options) {

  return request(() => cloudApi.get('/venues', inAccount(options)))

}



export async function createVenue(payload, options) {

  return request(() => cloudApi.post('/venues', payload, inAccount(options)))

}



/** `quiet` keeps a refusal off the page banner, for a screen that explains it beside the field. */
export async function patchVenue(venueId, payload, options) {

  return request(() => cloudApi.patch(`/venues/${venueId}`, payload, {
    ...inAccount(options),
    ...(options?.quiet ? { reportPageError: false } : {}),
  }))

}

/** FR-SW-SVC-034: who owns the venue's schedule. */
export async function setSchedulingMode(venueId, payload) {
  return request(() => cloudApi.put(`/venues/${encodeURIComponent(venueId)}/scheduling-mode`, payload, { reportPageError: false }))
}

/** The calendar link is returned once. An earlier link stops working. */
export async function createCalendarLink(venueId) {
  const result = await request(() => cloudApi.post(`/venues/${encodeURIComponent(venueId)}/ical-secret`, {}, { reportPageError: false }))
  const path = result.data?.feedPath
  return path ? { ...result, url: new URL(`${getCloudApiBaseUrl().replace(/\/$/, '')}${path}`, window.location.origin).href } : result
}

/** The connected booking systems of the open customer. Account Owner and above. */
export async function listIntegrationClients() {
  return request(() => cloudApi.get('/integration-clients', { reportPageError: false }))
}

export async function sendMachineCommand(venueId, instanceId, payload) {
  return request(() => cloudApi.post(
    `/venues/${encodeURIComponent(venueId)}/devices/${encodeURIComponent(instanceId)}/commands`,
    payload,
    // Each dashboard shows the refusal beside its machines.
    { reportPageError: false },
  ))
}

export async function getMachineCommand(venueId, instanceId, commandId) {
  return request(() => cloudApi.get(
    `/venues/${encodeURIComponent(venueId)}/devices/${encodeURIComponent(instanceId)}/commands/${encodeURIComponent(commandId)}`,
    { gatewaySignIn: false },
  ))
}

export async function extendReservation(slotId, minutes) {
  return request(() => cloudApi.post(`/reservations/${encodeURIComponent(slotId)}/extend`, { minutes }))
}

export async function createCalendarBlock(instanceId, payload) {
  return request(() => cloudApi.post(`/devices/${encodeURIComponent(instanceId)}/calendar/blocks`, payload))
}

export async function releaseCalendarBlock(instanceId, entryId) {
  return request(() => cloudApi.delete(`/devices/${encodeURIComponent(instanceId)}/calendar/blocks/${encodeURIComponent(entryId)}`))
}

export async function getLatestDeviceTelemetry(instanceId) {
  return request(() => cloudApi.get(`/devices/${encodeURIComponent(instanceId)}/telemetry/latest`))
}

export async function getMachineLive(venueId, instanceId) {
  return request(() => cloudApi.get(
    `/venues/${encodeURIComponent(venueId)}/devices/${encodeURIComponent(instanceId)}/live`,
  ))
}

export async function getDispatchQueue(venueId) {
  // The browser was replaying an empty queue from before the machines existed.
  // A new query each poll misses that stored response.
  return request(() => cloudApi.get(`/venues/${encodeURIComponent(venueId)}/dispatch-queue`, {
    params: { _: Date.now() },
    headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
  }))
}

export async function addDispatchEntry(venueId, payload) {
  return request(() => cloudApi.post(`/venues/${encodeURIComponent(venueId)}/dispatch-queue/entries`, payload))
}

export async function pauseDispatchQueue(venueId, payload = {}) {
  return request(() => cloudApi.post(`/venues/${encodeURIComponent(venueId)}/dispatch-queue/pause`, payload))
}

export async function callNextRider(venueId, payload = {}) {
  return request(() => cloudApi.post(`/venues/${encodeURIComponent(venueId)}/dispatch-queue/call-next`, payload))
}

export async function updateDispatchEntry(venueId, entryId, payload) {
  return request(() => cloudApi.patch(
    `/venues/${encodeURIComponent(venueId)}/dispatch-queue/entries/${encodeURIComponent(entryId)}`,
    payload,
  ))
}

export async function removeDispatchEntry(venueId, entryId) {
  return request(() => cloudApi.delete(
    `/venues/${encodeURIComponent(venueId)}/dispatch-queue/entries/${encodeURIComponent(entryId)}`,
  ))
}

export async function dropPartyRider(venueId, entryId, payload = {}) {
  return request(() => cloudApi.post(
    `/venues/${encodeURIComponent(venueId)}/dispatch-queue/entries/${encodeURIComponent(entryId)}/drop`,
    payload,
  ))
}

export async function reassignPartyBay(venueId, entryId, payload = {}) {
  return request(() => cloudApi.post(
    `/venues/${encodeURIComponent(venueId)}/dispatch-queue/entries/${encodeURIComponent(entryId)}/reassign`,
    payload,
  ))
}

export async function stopAllDispatchMachines(venueId) {
  return request(() => cloudApi.post(
    `/venues/${encodeURIComponent(venueId)}/dispatch-queue/stop-all`,
    {},
    { reportPageError: false },
  ))
}

/** Every boarding machine of one party, or none of them. */
export async function dispatchParty(venueId, entryId, payload = {}) {
  return request(() => cloudApi.post(
    `/venues/${encodeURIComponent(venueId)}/dispatch-queue/entries/${encodeURIComponent(entryId)}/dispatch`,
    payload,
    { reportPageError: false },
  ))
}

export async function dispatchMachine(venueId, instanceId, payload = {}) {
  return request(() => cloudApi.post(
    `/venues/${encodeURIComponent(venueId)}/machines/${encodeURIComponent(instanceId)}/dispatch`,
    payload,
  ))
}

export async function setMachineDispatchState(venueId, instanceId, payload) {
  return request(() => cloudApi.post(
    `/venues/${encodeURIComponent(venueId)}/machines/${encodeURIComponent(instanceId)}/dispatch/state`,
    payload,
  ))
}

export async function endMachineCycle(venueId, instanceId, payload = {}) {
  return request(() => cloudApi.post(
    `/venues/${encodeURIComponent(venueId)}/machines/${encodeURIComponent(instanceId)}/dispatch/end-cycle`,
    payload,
  ))
}

export async function getTrainingBoard(venueId) {
  return request(() => cloudApi.get(`/venues/${encodeURIComponent(venueId)}/training-board`))
}

export async function listCohorts() {
  return request(() => cloudApi.get('/cohorts'))
}

export async function createCohort(payload = {}) {
  return request(() => cloudApi.post('/cohorts', payload))
}

export async function getCohort(cohortId) {
  return request(() => cloudApi.get(`/cohorts/${encodeURIComponent(cohortId)}`))
}

export async function listCohortCandidates(cohortId) {
  return request(() => cloudApi.get(`/cohorts/${encodeURIComponent(cohortId)}/candidates`))
}

export async function setCohortTrainees(cohortId, traineeUserIds) {
  return request(() => cloudApi.put(`/cohorts/${encodeURIComponent(cohortId)}/trainees`, { traineeUserIds }))
}

export async function createCohortBlock(cohortId, payload) {
  return request(() => cloudApi.post(`/cohorts/${encodeURIComponent(cohortId)}/blocks`, payload))
}

export async function checkInCohortSeat(cohortId, slotId) {
  return request(() => cloudApi.post(`/cohorts/${encodeURIComponent(cohortId)}/seats/${encodeURIComponent(slotId)}/check-in`, {}))
}

export async function listVenueSimulatorScenarios() {
  return request(() => cloudApi.get('/venue-simulator/scenarios'))
}

export async function listVenueSimulatorConfigs() {
  return request(() => cloudApi.get('/venue-simulator/configs'))
}

export async function saveVenueSimulatorConfig(payload = {}) {
  return request(() => cloudApi.post('/venue-simulator/configs', payload))
}

export async function deleteVenueSimulatorConfig(configId) {
  return request(() => cloudApi.delete(`/venue-simulator/configs/${encodeURIComponent(configId)}`))
}

export async function listVenueSimulatorRuns() {
  return request(() => cloudApi.get('/venue-simulator/runs'))
}

export async function getVenueSimulatorRun(runId) {
  return request(() => cloudApi.get(`/venue-simulator/runs/${encodeURIComponent(runId)}`))
}

/**
 * API Gateway REST cuts the integration at 29 s, so waiting 60 s only hid a 504 behind a
 * long spinner. Fail just inside the gateway's own limit instead.
 */
const SIMULATOR_TIMEOUT_MS = 28000

export async function startVenueSimulatorRun(payload = {}) {
  return request(() => cloudApi.post('/venue-simulator/runs', payload, { timeout: SIMULATOR_TIMEOUT_MS }))
}

export async function tickVenueSimulatorRun(runId, payload = {}) {
  return request(() => cloudApi.post(`/venue-simulator/runs/${encodeURIComponent(runId)}/tick`, payload, { timeout: SIMULATOR_TIMEOUT_MS }))
}

export async function controlVenueSimulatorRun(runId, payload = {}) {
  return request(() => cloudApi.post(`/venue-simulator/runs/${encodeURIComponent(runId)}/control`, payload, { timeout: SIMULATOR_TIMEOUT_MS }))
}

export async function injectVenueSimulatorEvent(runId, payload = {}) {
  return request(() => cloudApi.post(`/venue-simulator/runs/${encodeURIComponent(runId)}/inject`, payload, { timeout: SIMULATOR_TIMEOUT_MS }))
}

export async function stopVenueSimulatorRun(runId, payload = {}) {
  return request(() => cloudApi.post(`/venue-simulator/runs/${encodeURIComponent(runId)}/stop`, payload, { timeout: SIMULATOR_TIMEOUT_MS }))
}

export async function resetVenueSimulatorRun(runId) {
  return request(() => cloudApi.post(`/venue-simulator/runs/${encodeURIComponent(runId)}/reset`, {}, { timeout: SIMULATOR_TIMEOUT_MS }))
}

/**
 * Reset a run to completion. A large run holds more records than one request can remove
 * inside the gateway cap, so the server answers `complete: false` with what is left and
 * expects to be called again.
 */
export async function resetVenueSimulatorRunFully(runId, { maxCalls = 20 } = {}) {
  let last = null
  for (let i = 0; i < maxCalls; i += 1) {
    last = await resetVenueSimulatorRun(runId)
    if (last.error) return last
    if (last.data?.complete !== false) return last
  }
  return { ...last, data: { ...(last.data || {}), exhausted: true } }
}



export async function setDevicePublicBooking(instanceId, publicBooking) {

  return request(() => cloudApi.patch(`/devices/${instanceId}/public-booking`, { publicBooking }))

}



export async function deactivateVenue(venueId, options) {

  return request(() => cloudApi.delete(`/venues/${venueId}`, inAccount(options)))

}



/** FR-SW-SVC-003: what deactivating a customer, an operator account, or a venue reaches. */
export async function getDeactivationImpact(kind, id, options) {
  return request(() => cloudApi.get(`/${kind}/${encodeURIComponent(id)}/deactivation-impact`, inAccount(options)))
}

export async function listOperators(options) {

  return request(() => cloudApi.get('/operators', inAccount(options)))

}



export async function createOperator(payload) {

  return request(() => cloudApi.post('/operators', payload))

}



export async function patchOperator(operatorId, payload) {

  return request(() => cloudApi.patch(`/operators/${operatorId}`, payload))

}



export async function deactivateOperator(operatorId) {

  return request(() => cloudApi.delete(`/operators/${operatorId}`))

}



export async function listCustomers() {

  return request(() => cloudApi.get('/customers'))

}



export async function createCustomer(payload) {

  return request(() => cloudApi.post('/customers', payload))

}



export async function patchCustomer(customerId, payload) {

  return request(() => cloudApi.patch(`/customers/${customerId}`, payload))

}



export async function deactivateCustomer(customerId) {

  return request(() => cloudApi.delete(`/customers/${customerId}`))

}



export async function listVenueRoles(venueId) {

  return request(() => cloudApi.get(`/venues/${venueId}/roles`))

}



export async function assignVenueRole(venueId, payload) {

  return request(() => cloudApi.post(`/venues/${venueId}/roles`, payload))

}



export async function unassignVenueRole(venueId, assignmentId) {

  return request(() => cloudApi.delete(`/venues/${venueId}/roles/${assignmentId}`))

}



export async function listRoleBindings() {

  return request(() => cloudApi.get('/role-bindings'))

}



export async function grantRoleBinding(payload) {

  return request(() => cloudApi.post('/role-bindings', payload))

}



export async function revokeRoleBinding(bindingId) {

  return request(() => cloudApi.delete(`/role-bindings/${encodeURIComponent(bindingId)}`))

}



export async function listStaffInvitations() {

  return request(() => cloudApi.get('/staff-invitations'))

}



export async function createStaffInvitation(payload, options) {

  return request(() => cloudApi.post('/staff-invitations', payload, inAccount(options)))

}



export async function revokeStaffInvitation(inviteId) {

  return request(() => cloudApi.delete(`/staff-invitations/${encodeURIComponent(inviteId)}`))

}



export async function resendStaffInvitation(inviteId) {
  return request(() => cloudApi.post(`/staff-invitations/${encodeURIComponent(inviteId)}/resend`, {}))
}

export async function acceptStaffInvitation(token) {

  return request(() => cloudApi.post('/staff-invitations/accept', { token }))

}



export async function disableStaff(principal, payload = {}) {

  return request(() => cloudApi.post(`/staff/${encodeURIComponent(principal)}/disable`, payload))

}



export async function suspendStaff(principal) {

  return request(() => cloudApi.post(`/staff/${encodeURIComponent(principal)}/suspend`, {}))

}



export async function enableStaff(principal) {

  return request(() => cloudApi.post(`/staff/${encodeURIComponent(principal)}/enable`, {}))

}

export async function listAccessReviews() {
  return request(() => cloudApi.get('/access-reviews'))
}

/** Cloud Administrator: the latest review of every operator account. */
export async function getAccessReviewCompletion() {
  return request(() => cloudApi.get('/access-reviews/completion'))
}

export async function getAccessReview(reviewId) {
  return request(() => cloudApi.get(`/access-reviews/${encodeURIComponent(reviewId)}`))
}

export async function openAccessReview() {
  return request(() => cloudApi.post('/access-reviews', {}))
}

/** decision is 'confirm' or 'remove'. */
export async function decideAccessReviewItem(reviewId, bindingId, decision) {
  return request(() => cloudApi.post(
    `/access-reviews/${encodeURIComponent(reviewId)}/items/${encodeURIComponent(bindingId)}`,
    { decision },
  ))
}

export async function restoreOperator(operatorId) {
  return request(() => cloudApi.post(`/admin/operators/${encodeURIComponent(operatorId)}/restore`, {}))
}

export async function getMyProfile() {
  return request(() => cloudApi.get('/users/me'))
}

export async function patchMyProfile(body) {
  return request(() => cloudApi.patch('/users/me', body))
}

export async function verifyMyEmail(body) {
  return request(() => cloudApi.post('/users/me/email/verify', body))
}

export async function changeMyPassword(body) {
  return request(() => cloudApi.post('/users/me/password', body))
}

export async function changeMyProvider(body) {
  return request(() => cloudApi.post('/users/me/providers', body))
}

export async function signOutMyOtherSessions() {
  return request(() => cloudApi.post('/users/me/sessions/sign-out', {}))
}

export async function setMyAvatar(image) {
  return request(() => cloudApi.post('/users/me/avatar', { image }))
}

export async function clearMyAvatar() {
  return request(() => cloudApi.delete('/users/me/avatar'))
}



export async function listLicensePlans() {

  return request(() => cloudApi.get('/license-plans'))

}



export async function upsertLicensePlan(planId, payload) {

  return request(() => cloudApi.put(`/license-plans/${planId}`, payload))

}



export async function getReleaseHealth(query = {}) {

  const params = new URLSearchParams()

  if (query.channel) params.set('channel', query.channel)

  if (query.release) params.set('release', query.release)

  const suffix = params.toString() ? `?${params}` : ''

  return request(() => cloudApi.get(`/fleet/release-health${suffix}`))

}



export async function renewLicense(licenseId, payload = {}) {

  return request(() => cloudApi.post(`/licenses/${licenseId}/renew`, payload))

}



export async function listCommerceOfferings(query = {}) {

  const params = new URLSearchParams()

  if (query.offeringType) params.set('offeringType', query.offeringType)

  if (query.stream) params.set('stream', query.stream)

  const qs = params.toString()

  return request(() => cloudApi.get(`/commerce/catalog${qs ? `?${qs}` : ''}`))

}



export async function checkCommerceCompatibility(payload) {

  return request(() => cloudApi.post('/commerce/compatibility', payload))

}



export async function listCommerceOrders() {

  return request(() => cloudApi.get('/commerce/orders'))

}



export async function createCommerceOrder(payload) {

  return request(() => cloudApi.post('/commerce/orders', payload))

}



export async function listCommerceQuotes() {

  return request(() => cloudApi.get('/commerce/quotes'))

}



export async function getCommerceQuote(quoteId) {

  return request(() => cloudApi.get(`/commerce/quotes/${quoteId}`))

}



export async function createCommerceQuote(payload) {

  return request(() => cloudApi.post('/commerce/quotes', payload))

}



export async function getRevenueReport(query = {}) {

  const params = new URLSearchParams()

  if (query.from) params.set('from', query.from)

  if (query.to) params.set('to', query.to)

  const qs = params.toString()

  return request(() => cloudApi.get(`/billing/revenue-report${qs ? `?${qs}` : ''}`))

}

export async function listBillingCycles() {
  return request(() => cloudApi.get('/billing/cycles'))
}

export async function createBillingCycle(payload) {
  return request(() => cloudApi.post('/billing/cycles', payload))
}

export async function listBillingInvoices() {
  return request(() => cloudApi.get('/billing/invoices'))
}

export async function generateBillingInvoice(cycleId) {
  return request(() => cloudApi.post(`/billing/cycles/${cycleId}/invoice`))
}

export async function reconcileBillingCycle(cycleId, payload) {
  return request(() => cloudApi.post(`/billing/cycles/${cycleId}/reconcile`, payload))
}

export async function estimateBillingTax(payload) {
  return request(() => cloudApi.post('/billing/tax-estimate', payload))
}



export async function listCatalogModels() {

  return request(() => cloudApi.get('/catalog/models'))

}



export async function listSupportTickets(query = {}) {

  const params = new URLSearchParams()

  if (query.deviceId) params.set('deviceId', query.deviceId)

  if (query.status) params.set('status', query.status)

  const qs = params.toString()

  return request(() => cloudApi.get(`/support/tickets${qs ? `?${qs}` : ''}`))

}



export async function createSupportTicket(payload) {

  return request(() => cloudApi.post('/support/tickets', payload))

}



export async function listDiagnosticCommands(query = {}) {

  const params = new URLSearchParams()

  if (query.deviceId) params.set('deviceId', query.deviceId)

  if (query.status) params.set('status', query.status)

  const qs = params.toString()

  return request(() => cloudApi.get(`/support/diagnostics/commands${qs ? `?${qs}` : ''}`))

}



export async function queueDiagnosticCommand(payload) {

  return request(() => cloudApi.post('/support/diagnostics/commands', payload))

}



export async function getOnboardingChecklist() {
  return request(() => cloudApi.get('/onboarding/checklist'))
}

export async function listIncidents(params = {}) {
  const qs = new URLSearchParams()
  if (params.venueId) qs.set('venueId', params.venueId)
  if (params.injured) qs.set('injured', params.injured)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return request(() => cloudApi.get(`/incidents${suffix}`))
}

export async function createIncident(payload) {
  return request(() => cloudApi.post('/incidents', payload))
}

export async function releaseIncidentHold(incidentId, payload) {
  return request(() => cloudApi.post(`/incidents/${incidentId}/hold/release`, payload))
}

// Audit & Privacy (FR-SW-SVC-015)
export async function listAuditLogs(query = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value)
  const qs = params.toString()
  return request(() => cloudApi.get(`/audit/logs${qs ? `?${qs}` : ''}`))
}

export async function exportPlayerData(subjectUserId) {
  return request(() => cloudApi.post('/audit/data-export', { subjectUserId }))
}

export async function erasePlayerData(subjectUserId) {
  return request(() => cloudApi.post('/audit/erasure', { subjectUserId }))
}

export async function listRetentionPolicies() {
  return request(() => cloudApi.get('/audit/retention-policies'))
}

export async function setRetentionPolicy(dataClass, payload) {
  return request(() => cloudApi.put(`/audit/retention-policies/${encodeURIComponent(dataClass)}`, payload))
}

export async function listSupportGrants() {
  return request(() => cloudApi.get('/support-grants'))
}

export async function endSupportGrant(grantId) {
  return request(() => cloudApi.post(`/support-grants/${encodeURIComponent(grantId)}/end`, {}))
}

/** G-157 / FR-SW-SVC-016: a 15-minute token to act as a customer's administrator. */
export async function createImpersonation(operatorId, reason) {
  return request(() => cloudApi.post('/admin/impersonation', { operatorId, reason }))
}

/** G-157 / FR-SW-AUTH-017: a Support Agent asks to read one customer's records for an open ticket. */
export async function requestSupportAccess({ tenantId, ticketId, reason, hours }) {
  return request(() => cloudApi.post('/support-access', { tenantId, ticketId, reason, ...(hours ? { hours } : {}) }))
}

/** The Support Agent's own grants, newest first. */
export async function listMySupportAccess() {
  return request(() => cloudApi.get('/support-access'))
}

export async function endMySupportAccess(grantId) {
  return request(() => cloudApi.post(`/support-access/${encodeURIComponent(grantId)}/end`, {}))
}

/* ----- G-94 / FR-SW-SVC-027: organizations ----- */

export async function listOrganizations() {
  return request(() => cloudApi.get('/organizations'))
}

export async function getOrganization(orgId) {
  return request(() => cloudApi.get(`/organizations/${encodeURIComponent(orgId)}`))
}

export async function createOrganization(payload) {
  return request(() => cloudApi.post('/organizations', payload))
}

export async function grantOrganizationAdmin(orgId, payload) {
  return request(() => cloudApi.post(`/organizations/${encodeURIComponent(orgId)}/admins`, payload))
}

export async function revokeOrganizationAdmin(orgId, principal) {
  return request(() => cloudApi.delete(`/organizations/${encodeURIComponent(orgId)}/admins/${encodeURIComponent(principal)}`))
}

export async function proposeOrganizationMember(orgId, tenantId) {
  return request(() => cloudApi.post(`/organizations/${encodeURIComponent(orgId)}/members`, { tenantId }))
}

export async function endOrganizationMember(orgId, tenantId) {
  return request(() => cloudApi.delete(`/organizations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(tenantId)}`))
}

export async function getOrganizationRollup(orgId, query = {}) {
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== '')).toString()
  return request(() => cloudApi.get(`/organizations/${encodeURIComponent(orgId)}/rollup${qs ? `?${qs}` : ''}`))
}

export async function listMemberCohorts(orgId, tenantId) {
  return request(() => cloudApi.get(`/organizations/${encodeURIComponent(orgId)}/tenants/${encodeURIComponent(tenantId)}/cohorts`))
}

export async function listMemberPlayers(orgId, tenantId) {
  return request(() => cloudApi.get(`/organizations/${encodeURIComponent(orgId)}/tenants/${encodeURIComponent(tenantId)}/players`))
}

/** A member customer's agreements, invoices and placement statements; each read is audited in the member. */
export async function listMemberAgreements(orgId, tenantId) {
  return request(() => cloudApi.get(`/organizations/${encodeURIComponent(orgId)}/tenants/${encodeURIComponent(tenantId)}/agreements`))
}

export async function listMemberInvoices(orgId, tenantId) {
  return request(() => cloudApi.get(`/organizations/${encodeURIComponent(orgId)}/tenants/${encodeURIComponent(tenantId)}/invoices`))
}

export async function listMemberStatements(orgId, tenantId) {
  return request(() => cloudApi.get(`/organizations/${encodeURIComponent(orgId)}/tenants/${encodeURIComponent(tenantId)}/placement-statements`))
}

export async function setMemberCohortTrainees(orgId, tenantId, cohortId, traineeUserIds) {
  return request(() => cloudApi.put(
    `/organizations/${encodeURIComponent(orgId)}/tenants/${encodeURIComponent(tenantId)}/cohorts/${encodeURIComponent(cohortId)}/trainees`,
    { traineeUserIds },
  ))
}

/** The open customer's side: its organization, an invitation to accept, and the Player data grant. */
export async function getOrganizationMembership() {
  return request(() => cloudApi.get('/organization-membership'))
}

export async function acceptOrganizationMembership(orgId) {
  return request(() => cloudApi.post('/organization-membership/accept', { orgId }))
}

export async function leaveOrganization(orgId) {
  return request(() => cloudApi.post('/organization-membership/leave', { orgId }))
}

export async function setOrganizationPlayerData(granted) {
  return request(() => cloudApi.put('/organization-membership/player-data', { granted }))
}

export async function listFeatureFlags() {
  return request(() => cloudApi.get('/admin/feature-flags'))
}

/** On or off for the open customer only. */
export async function setCustomerFeature(flagId, enabled) {
  return request(() => cloudApi.put(`/admin/feature-flags/${encodeURIComponent(flagId)}/overrides`, { enabled }))
}

// G-233 / FR-SW-SVC-021, SVC-023: agreements and monthly placement statements.
export async function listCommerceAgreements() {
  return request(() => cloudApi.get('/commerce/agreements'))
}

export async function createCommerceAgreement(payload) {
  return request(() => cloudApi.post('/commerce/agreements', payload))
}

export async function activateCommerceAgreement(agreementId, payload = {}) {
  return request(() => cloudApi.post(`/commerce/agreements/${encodeURIComponent(agreementId)}/activate`, payload))
}

export async function attachCommerceAgreementDevice(agreementId, deviceId) {
  return request(() => cloudApi.post(`/commerce/agreements/${encodeURIComponent(agreementId)}/devices`, { deviceId }))
}

export async function transitionCommerceAgreement(agreementId, payload) {
  return request(() => cloudApi.post(`/commerce/agreements/${encodeURIComponent(agreementId)}/transitions`, payload))
}

export async function listPlacementStatements() {
  return request(() => cloudApi.get('/billing/placement-statements'))
}

export async function createPlacementStatement(agreementId, period) {
  return request(() => cloudApi.post('/billing/placement-statements', { agreementId, period }))
}

export async function acceptPlacementException(statementId, exceptionId) {
  return request(() => cloudApi.post(
    `/billing/placement-statements/${encodeURIComponent(statementId)}/exceptions/${encodeURIComponent(exceptionId)}`,
  ))
}

export async function closePlacementStatement(statementId) {
  return request(() => cloudApi.post(`/billing/placement-statements/${encodeURIComponent(statementId)}/close`))
}

// G-220 / FR-SW-SVC-012: a Field Service Technician's ticket, RMA, parts, window and lockout work.
export async function patchSupportTicket(ticketId, payload) {
  return request(() => cloudApi.patch(`/support/tickets/${encodeURIComponent(ticketId)}`, payload))
}

export async function listRmas(params = {}) {
  return request(() => cloudApi.get('/support/rma', { params }))
}

export async function createRma(payload) {
  return request(() => cloudApi.post('/support/rma', payload))
}

export async function patchRma(rmaId, payload) {
  return request(() => cloudApi.patch(`/support/rma/${encodeURIComponent(rmaId)}`, payload))
}

export async function listPartsOrders(params = {}) {
  return request(() => cloudApi.get('/support/parts-orders', { params }))
}

export async function createPartsOrder(payload) {
  return request(() => cloudApi.post('/support/parts-orders', payload))
}

export async function patchPartsOrder(orderId, payload) {
  return request(() => cloudApi.patch(`/support/parts-orders/${encodeURIComponent(orderId)}`, payload))
}

export async function listMaintenanceWindows(params = {}) {
  return request(() => cloudApi.get('/support/maintenance-windows', { params }))
}

export async function scheduleMaintenanceWindow(payload) {
  return request(() => cloudApi.post('/support/maintenance-windows', payload))
}

export async function patchMaintenanceWindow(windowId, payload) {
  return request(() => cloudApi.patch(`/support/maintenance-windows/${encodeURIComponent(windowId)}`, payload))
}

export async function completeMaintenanceWindow(windowId, payload = {}) {
  return request(() => cloudApi.post(`/support/maintenance-windows/${encodeURIComponent(windowId)}/complete`, payload))
}

export async function getDeviceLockout(instanceId) {
  return request(() => cloudApi.get(`/support/lockout/${encodeURIComponent(instanceId)}`))
}

export async function lockDevice(instanceId, reason) {
  return request(() => cloudApi.post(`/support/lockout/${encodeURIComponent(instanceId)}`, { reason }))
}

export async function unlockDevice(instanceId, reason) {
  return request(() => cloudApi.delete(`/support/lockout/${encodeURIComponent(instanceId)}`, { data: { reason } }))
}

// G-220 / FR-SW-SVC-007: a Fleet Administrator's channel change and rollback for one machine.
export async function setDeviceUpdateChannel(instanceId, channel, reason) {
  return request(() => cloudApi.put(`/devices/${encodeURIComponent(instanceId)}/update-channel`, { channel, ...(reason ? { reason } : {}) }))
}

export async function queueDeviceRollback(instanceId, targetVersion) {
  return request(() => cloudApi.post('/updates/rollback', { instanceId, ...(targetVersion ? { targetVersion } : {}) }))
}

// G-220 / FR-SW-SVC-017, SVC-011: a Fleet Administrator's model settings and alert rules.
export async function updateModelLifecycle(productId, payload) {
  return request(() => cloudApi.patch(`/catalog/models/${encodeURIComponent(productId)}`, payload))
}

export async function createPresetVersion(productId, payload) {
  return request(() => cloudApi.post(`/catalog/models/${encodeURIComponent(productId)}/preset-versions`, payload))
}

export async function createAlertRule(payload) {
  return request(() => cloudApi.post('/alert-rules', payload))
}

// G-220: edit one inventory line of a machine (serial, version, configured value, status).
export async function patchDeviceInventoryItem(deviceId, componentId, payload) {
  return request(() => cloudApi.patch(`/devices/${encodeURIComponent(deviceId)}/inventory/${encodeURIComponent(componentId)}`, payload))
}

// G-220 / FR-SW-SVC-011: edit or disable an alert rule.
export async function updateAlertRule(ruleId, payload) {
  return request(() => cloudApi.patch(`/alert-rules/${encodeURIComponent(ruleId)}`, payload))
}

// G-228 / FR-SW-SVC-001: an Account Owner's or Venue Administrator's parts orders for one machine.
export async function listDevicePartsOrders(deviceId) {
  return request(() => cloudApi.get(`/devices/${encodeURIComponent(deviceId)}/parts-orders`))
}

export async function createDevicePartsOrder(deviceId, payload) {
  return request(() => cloudApi.post(`/devices/${encodeURIComponent(deviceId)}/parts-orders`, payload))
}

// G-230 / FR-SW-SVC-024: agreement invoices, payments and credit notes.
export async function generateAgreementInvoice(payload) {
  return request(() => cloudApi.post('/billing/agreement-invoices', payload))
}

export async function getInvoiceDetail(invoiceId) {
  return request(() => cloudApi.get(`/billing/invoices/${encodeURIComponent(invoiceId)}`))
}

export async function recordInvoicePayment(invoiceId, payload) {
  return request(() => cloudApi.post(`/billing/invoices/${encodeURIComponent(invoiceId)}/payments`, payload))
}

export async function issueCreditNote(invoiceId, payload) {
  return request(() => cloudApi.post(`/billing/invoices/${encodeURIComponent(invoiceId)}/credit-notes`, payload))
}

// G-243 / FR-SW-PLAY-013: open group sessions at a venue, and a late join or replacement.
export async function listGroupSessions(venueId) {
  return request(() => cloudApi.get('/group-sessions', { params: { venueId } }))
}

export async function changeGroupRoster(groupSessionId, payload) {
  return request(() => cloudApi.post(`/group-sessions/${encodeURIComponent(groupSessionId)}/roster`, payload))
}
