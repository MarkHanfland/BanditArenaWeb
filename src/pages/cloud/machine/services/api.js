/**
 * Machine screens on the cloud console read the machine's cloud record.
 * They do not call the device process on localhost. The local Bandit Arena
 * site still uses the device API when this app is not the cloud console.
 */
import { isCloudDeployment } from '../../../../config/runtime'
import { getConfig as readDeviceConfig, updateConfig as writeDeviceConfig } from '../../../../api/device/config'
import { getErrorEvents as readErrorEvents, getSafetyEvents as readSafetyEvents } from '../../../../api/device/events'
import {
  getServicesStatus as readServices,
  restartService as restartDeviceService,
  startService as startDeviceService,
  stopService as stopDeviceService,
} from '../../../../api/device/services'
import { getTelemetryCurrent as readTelemetry, getTelemetryStats as readTelemetryStats } from '../../../../api/device/treadmill'
import { getLatestDeviceTelemetry, sendMachineCommand } from '../../../../api/cloud/client'
import { normalizeSafetyTriggerKey } from '../components/safetyEventCopy'

const target = {
  venueId: '',
  instanceId: '',
  services: [],
  safetyEvents: [],
  legalHoldSessionIds: [],
  sessionId: '',
  sample: null,
  stats: null,
  tread: null,
  openxrRuntimeName: '',
}

const cloudTelemetryCache = {
  instanceId: '',
  at: 0,
  record: null,
  error: null,
}

const CLOUD_TELEMETRY_CACHE_MS = 1000

export function setMachineConsoleTarget(next = {}) {
  const instanceId = next.instanceId || ''
  if (instanceId !== target.instanceId) {
    cloudTelemetryCache.instanceId = ''
    cloudTelemetryCache.at = 0
    cloudTelemetryCache.record = null
    cloudTelemetryCache.error = null
  }
  target.venueId = next.venueId || ''
  target.instanceId = instanceId
  target.services = Array.isArray(next.services) ? next.services : []
  target.safetyEvents = Array.isArray(next.safetyEvents) ? next.safetyEvents : []
  target.legalHoldSessionIds = Array.isArray(next.legalHoldSessionIds) ? next.legalHoldSessionIds : []
  target.sessionId = next.sessionId || ''
  target.sample = next.sample && typeof next.sample === 'object' ? next.sample : null
  target.stats = next.stats && typeof next.stats === 'object' ? next.stats : null
  target.tread = next.tread && typeof next.tread === 'object' ? next.tread : null
  target.openxrRuntimeName = next.openxrRuntimeName || ''
}

function cloudConsole() {
  return isCloudDeployment()
}

function mapTelemetry(record) {
  if (!record || typeof record !== 'object') return null
  const samples = Array.isArray(record.samples) ? record.samples : []
  const last = samples[samples.length - 1] || {}
  const summary = record.summary && typeof record.summary === 'object' ? record.summary : {}
  const speed = Number(last.speedMps ?? last.speed ?? summary.averageSpeedMps ?? summary.maxSpeedMps)
  if (!last.user && !last.tread && !Number.isFinite(speed)) return null
  const treadSpeed = Number.isFinite(speed) ? speed : 0
  const received = Date.parse(record.receivedAt || '')
  return {
    ts: Number.isFinite(received) ? received * 1e6 : Date.now() * 1e6,
    user: last.user || {
      pos: last.pos || { x: 0, y: 0 },
      vel: last.vel || { x: 0, y: 0 },
      facing: last.facing || { x: 0, y: 1 },
      speed: treadSpeed,
      virtualSpeed: Number(last.virtualSpeed ?? treadSpeed) || 0,
      status: last.userStatus ?? last.status ?? 1,
      dist: Number(last.dist ?? 0) || 0,
    },
    tread: last.tread || {
      speed: treadSpeed,
      vel: last.vel || { x: 0, y: treadSpeed },
      dir: last.dir || { x: 0, y: 1 },
      tilt: last.tilt || { x: 0, y: 0 },
      state: last.state || 'USER_STANDBY',
    },
    // Only pass through a real avatar sample. Inventing (0, distance) makes VR POSITION
    // climb the Y axis while the treadmill compass still shows the walk direction.
    avatar: last.avatar && typeof last.avatar === 'object' ? last.avatar : null,
  }
}

async function readCloudTelemetry() {
  if (!target.instanceId) return { record: null, error: null }
  const fresh = cloudTelemetryCache.instanceId === target.instanceId
    && Date.now() - cloudTelemetryCache.at < CLOUD_TELEMETRY_CACHE_MS
  if (fresh) {
    return { record: cloudTelemetryCache.record, error: cloudTelemetryCache.error }
  }
  const cloud = await getLatestDeviceTelemetry(target.instanceId)
  const record = cloud.data?.telemetry || null
  cloudTelemetryCache.instanceId = target.instanceId
  cloudTelemetryCache.at = Date.now()
  cloudTelemetryCache.record = record
  cloudTelemetryCache.error = cloud.error || null
  return { record, error: cloud.error || null }
}

export async function getTelemetryCurrent() {
  if (cloudConsole()) {
    const sample = target.sample
    if (sample && (sample.user || sample.tread)) return { data: sample, error: null }
    return { data: null, error: null, noContent: true }
  }
  const local = await readTelemetry()
  if (local.data) return local
  if (target.instanceId) {
    const { record, error } = await readCloudTelemetry()
    if (error) return local
    const mapped = mapTelemetry(record)
    if (mapped) return { data: mapped, error: null }
    return { data: null, error: null, noContent: true }
  }
  return local
}

export async function getTelemetryStats() {
  if (cloudConsole()) {
    if (!target.stats) return { data: null, error: null }
    return { data: target.stats, error: null }
  }
  return readTelemetryStats()
}

export async function getConfig() {
  if (cloudConsole()) {
    const diameter = Number(target.tread?.diameter_meters)
    const wall = Number(target.tread?.safety_wall_thickness_meters)
    return {
      data: {
        tread: {
          diameter_meters: Number.isFinite(diameter) && diameter > 0 ? diameter : 2.8,
          safety_wall_thickness_meters: Number.isFinite(wall) && wall > 0 ? wall : 0.085,
        },
        openxr_runtime: { name: target.openxrRuntimeName || 'Cloud link' },
      },
      error: null,
    }
  }
  return readDeviceConfig()
}

export async function updateConfig(payload) {
  if (cloudConsole()) {
    if (!target.venueId || !target.instanceId) {
      return { data: null, error: 'This machine has no cloud link for that command' }
    }
    return cloudService('config-patch', null, payload)
  }
  return writeDeviceConfig(payload)
}

export async function getServicesStatus() {
  if (cloudConsole()) {
    return { data: { services: target.services }, error: null }
  }
  const local = await readServices()
  if (local.data?.services) return local
  if (target.services.length) return { data: { services: target.services }, error: null }
  return local
}

async function cloudService(type, serviceName, patch) {
  if (!target.venueId || !target.instanceId) {
    return { data: null, error: 'This machine has no cloud link for that command' }
  }
  const body = { type }
  if (serviceName) body.serviceName = serviceName
  if (patch) body.patch = patch
  const result = await sendMachineCommand(target.venueId, target.instanceId, body)
  if (result.error) {
    const message = result.error?.message || result.error?.error || result.error
    return { data: null, error: typeof message === 'string' ? message : 'Command failed' }
  }
  return { data: result.data, error: null }
}

export async function restartService(serviceName) {
  if (cloudConsole()) return cloudService('service-restart', serviceName)
  const local = await restartDeviceService(serviceName)
  if (!local.error) return local
  return cloudService('service-restart', serviceName)
}

export async function stopService(serviceName) {
  if (cloudConsole()) return cloudService('service-stop', serviceName)
  const local = await stopDeviceService(serviceName)
  if (!local.error) return local
  return cloudService('service-stop', serviceName)
}

export async function startService(serviceName) {
  if (cloudConsole()) return cloudService('service-start', serviceName)
  const local = await startDeviceService(serviceName)
  if (!local.error) return local
  return cloudService('service-start', serviceName)
}

export async function getErrorEvents() {
  if (cloudConsole()) return { data: { events: [] }, error: null }
  const local = await readErrorEvents()
  if (!local.error) return local
  if (target.instanceId) return { data: { events: [] }, error: null }
  return local
}

export async function getSafetyEvents() {
  const toCloudSafetyEvent = (item) => {
    const rawTrigger = item?.triggerCause || item?.safetyReason || item?.reason || item?.cause || ''
    const message = item?.message
      || item?.detail
      || rawTrigger
      || (item?.safetyLatched ? 'Safety stop latched' : (item?.treadmillState || 'Safety transition'))
    const sessionId = item?.sessionId || target.sessionId || ''
    const eventType = item?.eventType || (item?.safetyLatched ? 'SAFETY_STOP' : (item?.treadmillState || 'safety'))
    return {
      timestamp: item.at,
      severity: item.safetyLatched ? 'CRITICAL' : 'INFO',
      eventType,
      message,
      source: item.source || 'cloud-link',
      confidence: item.confidence,
      sessionId,
      legalHold: Boolean(item.legalHold || (sessionId && target.legalHoldSessionIds.includes(sessionId))),
      triggerCause: rawTrigger,
      triggerKey: normalizeSafetyTriggerKey({ eventType, triggerCause: rawTrigger, message, detail: item?.detail }),
    }
  }
  if (cloudConsole()) {
    return {
      data: {
        events: target.safetyEvents.map(toCloudSafetyEvent),
      },
      error: null,
    }
  }
  const local = await readSafetyEvents()
  if (!local.error) return local
  if (target.safetyEvents.length || target.instanceId) {
    return {
      data: {
        events: target.safetyEvents.map(toCloudSafetyEvent),
      },
      error: null,
    }
  }
  return local
}
