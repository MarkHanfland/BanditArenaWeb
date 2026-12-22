export const DEFAULT_SAFETY_EVENT_COPY = {
  'safety.eventType.safety_stop': 'Safety Stop',
  'safety.eventType.fall_detected': 'Fall Detected',
  'safety.eventType.stumble_detected': 'Stumble Detected',
  'safety.eventType.tracking_lost': 'Tracking Lost',
  'safety.eventType.low_confidence': 'Low Confidence',
  'safety.eventType.boundary_warning': 'Boundary Warning',
  'safety.eventType.boundary_violation': 'Boundary Violation',
  'safety.eventType.emergency_stop': 'Emergency Stop',
  'safety.eventType.sensor_failure': 'Sensor Failure',
  'safety.eventType.recovery': 'Recovery',
  'safety.eventType.tread_exit': 'Tread Exit',
  'safety.message.safety_stop_latched': 'Safety stop latched',
  'safety.message.safety_transition': 'Safety transition',
  'safety.trigger.fall_detected': 'Fall detected',
  'safety.trigger.boundary_breach': 'Boundary breach',
  'safety.trigger.tracking_lost': 'Tracking lost',
  'safety.trigger.tracking_confidence_low': 'Tracking confidence < 0.33',
  'safety.trigger.remote_operator_stop': 'Remote operator stop',
  'safety.trigger.emergency_stop_pressed': 'Emergency stop pressed',
  'safety.trigger.sensor_or_service_failure': 'Critical sensor or service failure',
  'safety.trigger.tread_exit': 'Tread exit',
  'safety.trigger.timing_budget_exceeded': 'Safety check ran too slowly',
  'safety.trigger.recovery': 'Recovery confirmed',
}

function lookupCopy(key, catalog = DEFAULT_SAFETY_EVENT_COPY, fallback = '') {
  return catalog[key] || fallback || key
}

function normalizeToken(value) {
  return String(value || '')
    .trim()
    .replace(/[\s-]+/g, '_')
    .replace(/[^\w]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
}

function eventTypeKey(eventType) {
  const token = normalizeToken(eventType).toLowerCase()
  return token ? `safety.eventType.${token}` : ''
}

export function eventTypeLabel(event, catalog = DEFAULT_SAFETY_EVENT_COPY) {
  const key = eventTypeKey(event?.eventType)
  if (key && DEFAULT_SAFETY_EVENT_COPY[key]) return lookupCopy(key, catalog)
  return String(event?.eventType || 'Safety').replace(/_/g, ' ')
}

export function normalizeSafetyTriggerKey(event) {
  const eventType = normalizeToken(event?.eventType)
  const raw = [
    event?.triggerCause,
    event?.reason,
    event?.cause,
    event?.detail,
    event?.message,
  ]
    .filter(Boolean)
    .map(normalizeToken)
    .join(' ')

  if (eventType === 'FALL_DETECTED' || raw.includes('FALL_DETECTED')) return 'safety.trigger.fall_detected'
  if (eventType === 'BOUNDARY_VIOLATION' || raw.includes('BOUNDARY_VIOLATION') || raw.includes('RIDER_OUTSIDE_BOUNDARY') || raw.includes('BOUNDARY_BREACH')) {
    return 'safety.trigger.boundary_breach'
  }
  if (eventType === 'TRACKING_LOST' || raw.includes('TRACKING_LOST')) return 'safety.trigger.tracking_lost'
  if (eventType === 'LOW_CONFIDENCE' || raw.includes('TRACKING_CONFIDENCE_TOO_LOW') || raw.includes('LOW_CONFIDENCE')) {
    return 'safety.trigger.tracking_confidence_low'
  }
  if (raw.includes('REMOTE_STOP') || raw.includes('REMOTE_OPERATOR_STOP') || raw.includes('SAFETY_STOP_REMOTE') || raw.includes('COMMAND_STOP')) {
    return 'safety.trigger.remote_operator_stop'
  }
  if (eventType === 'EMERGENCY_STOP' || raw.includes('EMERGENCY_STOP') || raw.includes('E_STOP')) {
    return 'safety.trigger.emergency_stop_pressed'
  }
  if (eventType === 'SENSOR_FAILURE' || raw.includes('SENSOR_FAILURE') || raw.includes('SERVICE_FAILURE')) {
    return 'safety.trigger.sensor_or_service_failure'
  }
  if (eventType === 'TREAD_EXIT' || raw.includes('TREAD_EXIT')) return 'safety.trigger.tread_exit'
  if (eventType === 'TIMING_BUDGET_EXCEEDED' || raw.includes('TIMING_BUDGET_EXCEEDED')) return 'safety.trigger.timing_budget_exceeded'
  if (eventType === 'RECOVERY' || raw.includes('RECOVERY')) return 'safety.trigger.recovery'
  return ''
}

export function triggerLabel(event, catalog = DEFAULT_SAFETY_EVENT_COPY) {
  const key = normalizeSafetyTriggerKey(event)
  if (key) return lookupCopy(key, catalog)
  return String(event?.triggerCause || event?.reason || event?.cause || event?.detail || '').trim()
}

export function messageLabel(event, catalog = DEFAULT_SAFETY_EVENT_COPY) {
  const trigger = triggerLabel(event, catalog)
  if (normalizeToken(event?.eventType) === 'SAFETY_STOP') {
    const base = lookupCopy('safety.message.safety_stop_latched', catalog)
    return trigger ? `${base} - ${trigger}` : base
  }
  const rawMessage = String(event?.message || '').trim()
  if (!rawMessage) {
    const typeLabel = eventTypeLabel(event, catalog)
    return trigger && typeLabel !== trigger ? `${typeLabel} - ${trigger}` : typeLabel
  }
  if (!trigger || rawMessage.toLowerCase().includes(trigger.toLowerCase())) return rawMessage
  return `${rawMessage} - ${trigger}`
}
