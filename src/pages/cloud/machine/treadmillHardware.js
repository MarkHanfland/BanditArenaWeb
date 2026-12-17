/** Certified rider envelope from FR-HW-MOVE-008 / FR-SW-SAFE-010. */
export const HEIGHT_MIN_M = 1.5
export const HEIGHT_MAX_M = 2.0
export const WEIGHT_MAX_LB = 330
export const TILT_LIMIT_DEG = 8
export const TRACKING_MIN_DEFAULT = 0.33

const ADMIN_GROUPS = new Set([
  'bandit-cloud-admin',
  'bandit-fleet-admin',
  'bandit-venue-admin',
  'bandit-account-owner',
  'bandit-technician',
  'bandit-developer',
])

export function canSeeHardwareIdentity(groups = []) {
  return groups.some((group) => ADMIN_GROUPS.has(group))
}

export function feetInches(meters) {
  const total = Math.round(Number(meters) * 39.3700787)
  if (!Number.isFinite(total)) return ''
  const feet = Math.floor(total / 12)
  const inches = total % 12
  return `${feet}'${inches}"`
}

export function riderEnvelope() {
  return {
    height: `${feetInches(HEIGHT_MIN_M)} – ${feetInches(HEIGHT_MAX_M)}`,
    weight: `${WEIGHT_MAX_LB} lb`,
  }
}

export function glbAssetPath(modelId, revision) {
  const model = modelId || 'unknown-model'
  const rev = revision || 'current'
  return `/models/${encodeURIComponent(model)}/${encodeURIComponent(rev)}.glb`
}

function num(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function text(value) {
  const raw = value == null ? '' : String(value).trim()
  return raw
}

function reported(value, format) {
  if (value == null || value === '') return 'Not reported'
  return format ? format(value) : String(value)
}

function riderPresent(sample) {
  const user = sample?.user
  if (!user) return false
  const status = user.status
  if (status === 4 || status === 'NONE' || status === 'none') return false
  const x = num(user.pos?.x)
  const y = num(user.pos?.y)
  return x != null || y != null || num(user.dist) != null
}

export function hardwareView({
  machine = {},
  sample = null,
  services = [],
  showIdentity = false,
  modelGlbUrl = '',
} = {}) {
  const envelope = riderEnvelope()
  const rawModelId = text(machine.model) || text(machine.productId)
  const rawProductId = text(machine.productId)
  const retired = rawProductId === 'product-demo-treadmill' || rawModelId === 'BanditArena-Alpha'
  const modelId = retired ? 'BanditArena-Core' : rawModelId
  const productId = retired ? 'bandit-arena-core' : rawProductId
  const revision = text(machine.hardwareRevision)
  // Prefer a signed inventory-preset URL. Static /models/... paths are not hosted on the console CDN.
  const glb = text(modelGlbUrl)
  const displayName = text(machine.productName)
    || (productId === 'bandit-arena-core' || /core/i.test(modelId) ? 'Bandit Arena Core' : '')
    || (productId === 'bandit-arena-pro' || /pro/i.test(modelId) ? 'Bandit Arena Pro' : '')
    || (productId === 'bandit-arena-frontier' || /frontier/i.test(modelId) ? 'Bandit Arena Frontier' : '')
    || modelId
    || 'Not reported'
  const radius = num(machine.tread?.diameter_meters) != null
    ? num(machine.tread.diameter_meters) / 2
    : num(sample?.tread?.diameter_meters) != null
      ? num(sample.tread.diameter_meters) / 2
      : null
  const confidence = num(machine.trackingConfidence ?? sample?.trackingConfidence)
  const threshold = num(machine.lowConfidenceThreshold ?? sample?.lowConfidenceThreshold) ?? TRACKING_MIN_DEFAULT
  const fresh = machine.trackingFresh === true || sample?.trackingFresh === true
  const latched = machine.safetyLatched === true || machine.treadmillState === 'SAFETY_STOP' || sample?.tread?.state === 3 || sample?.tread?.state === 'SAFETY_STOP'
  const heightM = num(sample?.user?.heightM ?? sample?.user?.measuredHeightM ?? machine.measuredHeightM)
  const dist = num(sample?.user?.dist)
  const posX = num(sample?.user?.pos?.x)
  const posY = num(sample?.user?.pos?.y)
  const present = riderPresent(sample)

  let trackingState = 'unknown'
  if (confidence != null) trackingState = fresh && confidence >= threshold ? 'ok' : 'low'
  let heightState = 'unknown'
  if (heightM != null) heightState = heightM >= HEIGHT_MIN_M && heightM <= HEIGHT_MAX_M ? 'within' : 'outside'
  else if (!present) heightState = 'unoccupied'
  let boundaryState = 'unknown'
  if (dist != null && radius != null) boundaryState = dist <= radius ? 'inside' : 'outside'
  else if (!present) boundaryState = 'unoccupied'

  let gate = { tone: 'default', label: 'Not reported' }
  if (latched) gate = { tone: 'error', label: 'Blocked: Safety Stop Latched' }
  else if (heightState === 'outside') gate = { tone: 'error', label: 'Blocked: Measured Height Outside Model' }
  else if (boundaryState === 'outside') gate = { tone: 'error', label: 'Blocked: Rider Outside Boundary' }
  else if (trackingState === 'low') gate = { tone: 'warning', label: 'Blocked: Tracking Confidence Low' }
  else if (trackingState === 'ok' && boundaryState === 'inside' && heightState === 'within') {
    gate = { tone: 'success', label: 'Ready' }
  } else if (trackingState === 'ok' && (boundaryState === 'inside' || boundaryState === 'unoccupied') && heightState === 'unoccupied') {
    gate = { tone: 'warning', label: 'Blocked: Unoccupied' }
  }

  const cause = text(machine.safetyCause || machine.latchCause)
  const latchDetail = latched
    ? (cause || 'Latched')
    : 'Clear'

  const heightDetail = heightState === 'within' || heightState === 'outside'
    ? `${feetInches(heightM)} • ${heightState === 'within' ? 'Within Limits' : 'Outside Limits'}`
    : heightState === 'unoccupied'
      ? 'Unoccupied'
      : 'Not reported'

  const boundaryDetail = boundaryState === 'inside'
    ? 'Inside Safe Zone'
    : boundaryState === 'outside'
      ? 'Outside Boundary'
      : boundaryState === 'unoccupied'
        ? 'Unoccupied'
        : 'Not reported'
  const offset = posX != null && posY != null
    ? `${posX.toFixed(2)} m, ${posY.toFixed(2)} m`
    : ''

  const drive = sample?.drive || machine.drive || {}
  const roll = num(sample?.tread?.tilt?.x)
  const pitch = num(sample?.tread?.tilt?.y)
  const actuator = text(sample?.actuators?.health || machine.actuators?.health)
  const pressure = num(sample?.barrier?.pressurePsi ?? machine.barrier?.pressurePsi)
  const pressureMin = num(sample?.barrier?.pressureMinPsi ?? machine.barrier?.pressureMinPsi)
  const pressureMax = num(sample?.barrier?.pressureMaxPsi ?? machine.barrier?.pressureMaxPsi)
  const estop = sample?.estop?.closed ?? machine.estop?.closed

  const cameraRows = (services || []).filter((service) => /camera|kinect/i.test(service.serviceName || service.name || ''))
  const cameraConnected = cameraRows.filter((service) => service.running && service.hasHeartbeat !== false).length
  const cameraField = sample?.cameras || machine.cameras || {}
  const fps = num(cameraField.fps)
  const calibratedAt = showIdentity ? text(cameraField.calibratedAt || machine.lastExtrinsicCalibrationAt) : ''

  const storage = sample?.storage || machine.storage || {}
  const freeGb = num(storage.freeGb)
  const totalGb = num(storage.totalGb)

  return {
    model: {
      modelId: modelId || '',
      revision: revision || '',
      glb,
      name: displayName,
      serial: showIdentity ? (text(machine.computeSerialNumber) || text(machine.instanceId) || 'Not reported') : '',
      hardwareRevision: revision || 'Not reported',
      runtimeVersion: text(machine.openxrRuntimeName) || 'Not reported',
      firmwareVersion: text(machine.firmwareVersion) || 'Not reported',
      heightRange: envelope.height,
      maxWeight: envelope.weight,
    },
    gate: {
      ...gate,
      tracking: confidence == null
        ? 'Not reported'
        : `${confidence.toFixed(2)} / ≥ ${threshold.toFixed(2)} min`,
      latch: latchDetail,
      height: heightDetail,
      boundary: offset ? `${boundaryDetail} • ${offset}` : boundaryDetail,
    },
    mechanics: {
      rpm: reported(num(drive.rpm)),
      phaseCurrent: reported(num(drive.phaseCurrentA), (value) => `${value.toFixed(1)} A`),
      motorTemp: reported(num(drive.motorTempC), (value) => `${value.toFixed(0)} °C`),
      controllerTemp: reported(num(drive.controllerTempC), (value) => `${value.toFixed(0)} °C`),
      busVoltage: reported(num(drive.busVoltageV), (value) => `${value.toFixed(1)} V`),
      roll: roll == null ? 'Not reported' : `${roll.toFixed(1)}°`,
      pitch: pitch == null ? 'Not reported' : `${pitch.toFixed(1)}°`,
      tiltLimit: `±${TILT_LIMIT_DEG.toFixed(1)}°`,
      actuator: actuator || 'Not reported',
      pressure: pressure == null
        ? 'Not reported'
        : `${pressure.toFixed(1)} PSI${pressureMin != null && pressureMax != null ? ` • ${pressureMin.toFixed(1)}–${pressureMax.toFixed(1)} PSI` : ''}`,
      estop: estop == null ? 'Not reported' : (estop ? 'Closed / OK' : 'Open / Tripped'),
    },
    optical: {
      cameras: cameraRows.length
        ? `${cameraConnected}/${cameraRows.length} Cameras${cameraConnected === cameraRows.length ? ' Synced' : ''}${fps != null ? ` • ${fps.toFixed(0)} FPS` : ''}`
        : reported(cameraField.label),
      calibration: showIdentity ? (calibratedAt || 'Not reported') : '',
      freeGb,
      totalGb,
      storageLabel: freeGb != null && totalGb != null ? `${freeGb.toFixed(0)} GB / ${totalGb.toFixed(0)} GB Free` : 'Not reported',
      storagePct: freeGb != null && totalGb ? Math.max(0, Math.min(100, (freeGb / totalGb) * 100)) : null,
      installedPaks: reported(num(storage.installedPaks)),
      queuedLogs: reported(num(storage.queuedLogs)),
    },
  }
}
