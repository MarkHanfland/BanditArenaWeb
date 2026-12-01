import axios from 'axios'

import { attachSessionRecovery, sessionNeedsSignIn } from '../../auth/expiredSession'

import { getCloudApiBaseUrl } from '../../config/runtime'

import { isE2eAuthBypass } from '../../auth/e2eAuth'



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

  if (_activeTenant) {

    config.headers['x-bandit-tenant'] = _activeTenant

  } else {

    delete config.headers['x-bandit-tenant']

  }

  // TR-OBS-002: one W3C trace per request; the cloud returns its id as correlationId.

  config.headers.traceparent = newTraceparent()

  return config

})



attachSessionRecovery(cloudApi, {

  refresh: () => (_refreshCallback ? _refreshCallback() : false),

  signedIn: () => Boolean(_authToken),

  expired: () => sessionNeedsSignIn(_authToken),

  onSignIn: () => {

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

      correlationId,

    }

  }

}



/** FR-SW-AUTH-011: the caller's role bindings and tenants, for the scope switcher. */

export async function getMyRoleBindings() {

  return request(() => cloudApi.get('/role-bindings/me'))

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

  return request(() => cloudApi.get('/users'))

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



export async function publishMedia(payload) {

  return request(() => cloudApi.post('/media', payload))

}



export async function updateMedia(mediaId, payload) {

  return request(() => cloudApi.patch(`/media/${mediaId}`, payload))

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



export async function createSession(payload) {
  return request(() => cloudApi.post('/sessions', payload))
}

export async function closeSession(sessionId, payload = {}) {
  return request(() => cloudApi.post(`/sessions/${sessionId}/close`, payload))
}

export async function getSession(sessionId) {
  return request(() => cloudApi.get(`/sessions/${sessionId}`))
}

export async function getSessionMetrics(sessionId) {
  return request(() => cloudApi.get(`/sessions/${sessionId}/metrics`))
}

export async function getSessionSafetyEvents(sessionId) {
  return request(() => cloudApi.get(`/sessions/${sessionId}/safety-events`))
}

export async function getSessionTimeline(sessionId) {
  return request(() => cloudApi.get(`/sessions/${sessionId}/timeline`))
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
export async function listVenueMediaLibrary(venueId) {
  return request(() => cloudApi.get(`/venues/${encodeURIComponent(venueId)}/media-library`))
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

export async function listVenues() {

  return request(() => cloudApi.get('/venues'))

}



export async function createVenue(payload) {

  return request(() => cloudApi.post('/venues', payload))

}



export async function patchVenue(venueId, payload) {

  return request(() => cloudApi.patch(`/venues/${venueId}`, payload))

}

export async function sendMachineCommand(venueId, instanceId, payload) {
  return request(() => cloudApi.post(
    `/venues/${encodeURIComponent(venueId)}/devices/${encodeURIComponent(instanceId)}/commands`,
    payload,
  ))
}

export async function getMachineLive(venueId, instanceId) {
  return request(() => cloudApi.get(
    `/venues/${encodeURIComponent(venueId)}/devices/${encodeURIComponent(instanceId)}/live`,
  ))
}



export async function setDevicePublicBooking(instanceId, publicBooking) {

  return request(() => cloudApi.patch(`/devices/${instanceId}/public-booking`, { publicBooking }))

}



export async function deactivateVenue(venueId) {

  return request(() => cloudApi.delete(`/venues/${venueId}`))

}



export async function listOperators() {

  return request(() => cloudApi.get('/operators'))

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


