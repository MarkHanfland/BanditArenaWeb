import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { Box, CircularProgress, Alert, Typography, Button } from '@mui/material'
import RefreshIcon from '@mui/icons-material/Refresh'
import { getConfig, getTelemetryCurrent, getTelemetryStats } from '../services/api'
import { SmoothVRTracker } from '../../../device/smoothVrTracker'
import DashboardStatusBar from './DashboardStatusBar'
import { IdleGateChecklist } from './SafetyGatePanel'
import { showDeckAvatar } from '../../liveQueue'

// Zoom-invariant UI scales from the June 2026 local dashboard (baseline sizes at the panel's first size).
const BASELINE_ICON_PX = 10
const TREAD_HEX_SCALE = 2.0
// Corner gizmos, 25% larger than the half-size (0.875) that cleared the tread.
const COMPASS_SCALE = 1.09375
const GRADE_SCALE = 1.09375
const RIGHT_USER_ICON_SCALE = 1.75
const CIRCLE_PADDING = 8
// Shoulder width used to size the runner against the tread scale.
const USER_SHOULDER_WIDTH_M = 0.42
// Regular product, from master-parameters: WellDiameter 2800 mm, gap to the safety inner face 85 mm.
const REGULAR_TREAD_DIAMETER_M = 2.8
const REGULAR_SAFETY_WALL_M = 0.085
const COMPASS_SIZE = 100
const GRADE_WIDTH = 150
const GRADE_HEIGHT = 92

function shortestAngleDelta(fromDegrees, toDegrees) {
  return ((((toDegrees - fromDegrees) % 360) + 540) % 360) - 180
}

function useTweenedAngle(targetDegrees) {
  const angleRef = useRef(targetDegrees)
  const [angle, setAngle] = useState(targetDegrees)

  useEffect(() => {
    const target = targetDegrees
    if (Math.abs(shortestAngleDelta(angleRef.current, target)) < 0.2) {
      angleRef.current = target
      setAngle(target)
      return undefined
    }
    let frame = 0
    let last = performance.now()
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const delta = shortestAngleDelta(angleRef.current, target)
      const step = 270 * dt
      if (Math.abs(delta) <= Math.max(step, 0.2)) {
        angleRef.current = target
        setAngle(target)
        return
      }
      angleRef.current += Math.sign(delta) * step
      setAngle(angleRef.current)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [targetDegrees])

  return angle
}

function useTweenedPoint(x, y) {
  const hasTarget = Number.isFinite(x) && Number.isFinite(y)
  const targetRef = useRef(hasTarget ? { x, y } : null)
  targetRef.current = hasTarget ? { x, y } : null
  const pointRef = useRef(hasTarget ? { x, y } : null)
  const [point, setPoint] = useState(hasTarget ? { x, y } : null)

  useEffect(() => {
    if (!hasTarget) return undefined
    if (!pointRef.current) {
      pointRef.current = { x: targetRef.current.x, y: targetRef.current.y }
      setPoint(pointRef.current)
    }
    let frame = 0
    let last = performance.now()
    const tick = (now) => {
      const target = targetRef.current
      const current = pointRef.current
      if (!target || !current) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const dx = target.x - current.x
      const dy = target.y - current.y
      if (Math.hypot(dx, dy) < 0.002) {
        if (current.x !== target.x || current.y !== target.y) {
          pointRef.current = { x: target.x, y: target.y }
          setPoint(pointRef.current)
        }
      } else {
        const blend = 1 - Math.exp(-dt / 0.09)
        pointRef.current = { x: current.x + dx * blend, y: current.y + dy * blend }
        setPoint(pointRef.current)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [hasTarget])

  return hasTarget ? point : null
}

// Stylish speed meter component
function SpeedMeter({ label, value, maxValue, color, glowColor, unit = 'm/s' }) {
  const percentage = Math.min((value / maxValue) * 100, 100)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, minWidth: 140, flex: '0 1 160px' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography
          variant="caption"
          sx={{
            color: '#888',
            fontWeight: 600,
            letterSpacing: 1,
            fontSize: '10px'
          }}
        >
          {label}
        </Typography>
        <Typography
          variant="caption"
          sx={{
            color: color,
            fontFamily: 'monospace',
            fontWeight: 700,
            fontSize: '13px',
            textShadow: `0 0 8px ${glowColor}`
          }}
        >
          {value.toFixed(2)} {unit}
        </Typography>
      </Box>
      <Box sx={{
        position: 'relative',
        height: 8,
        borderRadius: 4,
        backgroundColor: 'rgba(255,255,255,0.05)',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.1)'
      }}>
        {/* Background track with tick marks */}
        <Box sx={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          justifyContent: 'space-between',
          px: 0.5,
          alignItems: 'center'
        }}>
          {[...Array(10)].map((_, i) => (
            <Box
              key={i}
              sx={{
                width: 1,
                height: '60%',
                backgroundColor: 'rgba(255,255,255,0.1)'
              }}
            />
          ))}
        </Box>
        {/* Filled portion */}
        <Box sx={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: `${percentage}%`,
          background: `linear-gradient(90deg, ${color}66, ${color})`,
          borderRadius: 4,
          boxShadow: `0 0 12px ${glowColor}, inset 0 1px 0 rgba(255,255,255,0.3)`,
          transition: 'width 0.15s ease-out'
        }} />
        {/* Glossy overlay */}
        <Box sx={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, rgba(255,255,255,0.15) 0%, transparent 50%)',
          borderRadius: 4,
          pointerEvents: 'none'
        }} />
      </Box>
    </Box>
  )
}

// Session stats component
function SessionStat({ label, value, color }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0.25 }}>
      <Typography
        variant="caption"
        sx={{
          color: '#666',
          fontWeight: 600,
          letterSpacing: 1,
          fontSize: '9px'
        }}
      >
        {label}
      </Typography>
      <Typography
        variant="caption"
        sx={{
          color: color,
          fontFamily: 'monospace',
          fontWeight: 700,
          fontSize: '14px'
        }}
      >
        {value}
      </Typography>
    </Box>
  )
}

// 0° is screen-up (Bandit +Y forward), clockwise. The tread arrow and the corner gizmo both use this.
function banditCompassDegrees(dir) {
  const x = Number(dir?.x) || 0
  const y = Number(dir?.y) || 0
  if (Math.hypot(x, y) < 0.001) return null
  return Math.atan2(x, y) * 180 / Math.PI
}

function arrowLabel(angleDeg, radius) {
  const rad = angleDeg * Math.PI / 180
  const east = Math.sin(rad)
  const north = Math.cos(rad)
  return {
    x: 50 + radius * east,
    y: 50 - radius * north,
    anchor: east > 0.3 ? 'start' : east < -0.3 ? 'end' : 'middle',
    baseline: north > 0.3 ? 'auto' : north < -0.3 ? 'hanging' : 'middle',
  }
}

// Compass component - same heading as the local machine dashboard.
// 0° is up (Bandit +Y), clockwise. Tread and user arrows both use atan2(x, y).
function DirectionCompass({ treadDirection, userDirection, treadSpeed, scale = 1 }) {
  const compassSize = 100
  const center = compassSize / 2
  const outerRadius = 42
  const innerRadius = 28

  // Calculate angles (convert from Bandit coords to compass coords)
  // Bandit: +X=right, +Y=forward. Compass: 0°=up (forward), 90°=right
  const treadAngle = useMemo(() => banditCompassDegrees(treadDirection), [treadDirection])
  const userAngle = useMemo(() => banditCompassDegrees(userDirection), [userDirection])

  const showTread = treadSpeed > 0.05 && treadAngle !== null
  const showUser = userAngle !== null
  const treadLabel = showTread ? arrowLabel(treadAngle, 48) : null
  const userLabel = showUser ? arrowLabel(userAngle, 37) : null

  const labelPad = 36
  const compassBox = compassSize + labelPad * 2

  return (
    <Box sx={{
      position: 'absolute',
      top: 4 - labelPad,
      left: 26 - labelPad,
      zIndex: 30,
      pointerEvents: 'none',
      overflow: 'visible',
      transform: `scale(${scale})`,
      transformOrigin: `${labelPad}px ${labelPad}px`,
    }}>
      <svg
        width={compassBox}
        height={compassBox}
        viewBox={`0 0 ${compassBox} ${compassBox}`}
        overflow="visible"
        style={{ display: 'block' }}
      >
        <g transform={`translate(${labelPad}, ${labelPad})`}>
        <defs>
          {/* Outer ring gradient - tread color (cyan/teal) */}
          <linearGradient id="compassOuterGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00d4aa" stopOpacity="0.8" />
            <stop offset="50%" stopColor="#00b894" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#00d4aa" stopOpacity="0.8" />
          </linearGradient>

          {/* Inner ring gradient - user color (lighter aqua) */}
          <linearGradient id="compassInnerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00e5ff" stopOpacity="0.8" />
            <stop offset="50%" stopColor="#00bcd4" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#00e5ff" stopOpacity="0.8" />
          </linearGradient>

          {/* Glow filters */}
          <filter id="treadGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id="userGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Background circle */}
        <circle
          cx={center}
          cy={center}
          r={outerRadius + 4}
          fill="rgba(0,0,0,0.6)"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="1"
        />

        {/* Outer ring track (tread) */}
        <circle
          cx={center}
          cy={center}
          r={outerRadius}
          fill="none"
          stroke="rgba(0,212,170,0.15)"
          strokeWidth="8"
        />

        {/* Inner ring track (user) */}
        <circle
          cx={center}
          cy={center}
          r={innerRadius}
          fill="none"
          stroke="rgba(0,229,255,0.15)"
          strokeWidth="6"
        />

        {/* Cardinal direction marks */}
        {['N', 'E', 'S', 'W'].map((dir, i) => {
          const angle = i * 90 - 90 // N=up, E=right, S=down, W=left
          const rad = angle * Math.PI / 180
          const x = center + Math.cos(rad) * (outerRadius + 12)
          const y = center + Math.sin(rad) * (outerRadius + 12)
          return (
            <text
              key={dir}
              x={x}
              y={y}
              fill="#555"
              fontSize="8"
              fontFamily="Montserrat, sans-serif"
              fontWeight="600"
              textAnchor="middle"
              dominantBaseline="central"
            >
              {dir === 'N' ? '▲' : dir === 'S' ? '▼' : dir === 'E' ? '►' : '◄'}
            </text>
          )
        })}

        {/* Tick marks every 30 degrees */}
        {[...Array(12)].map((_, i) => {
          const angle = i * 30 - 90
          const rad = angle * Math.PI / 180
          const isMajor = i % 3 === 0
          const innerR = outerRadius - (isMajor ? 5 : 3)
          const outerR = outerRadius
          return (
            <line
              key={i}
              x1={center + Math.cos(rad) * innerR}
              y1={center + Math.sin(rad) * innerR}
              x2={center + Math.cos(rad) * outerR}
              y2={center + Math.sin(rad) * outerR}
              stroke={isMajor ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.15)"}
              strokeWidth={isMajor ? 2 : 1}
            />
          )
        })}

        {/* Tread direction indicator (outer ring) */}
        {showTread && (
          <g transform={`rotate(${treadAngle}, ${center}, ${center})`} filter="url(#treadGlow)">
            {/* Arrow pointing up (forward direction) */}
            <path
              d={`M ${center} ${center - outerRadius + 3} 
                  L ${center - 6} ${center - outerRadius + 12} 
                  L ${center - 2} ${center - outerRadius + 10}
                  L ${center - 2} ${center - outerRadius + 18}
                  L ${center + 2} ${center - outerRadius + 18}
                  L ${center + 2} ${center - outerRadius + 10}
                  L ${center + 6} ${center - outerRadius + 12} Z`}
              fill="#00d4aa"
              stroke="#00ffcc"
              strokeWidth="1"
            />
          </g>
        )}

        {/* User direction indicator (inner ring) */}
        {showUser && (
          <g transform={`rotate(${userAngle}, ${center}, ${center})`} filter="url(#userGlow)">
            {/* Smaller arrow for user */}
            <path
              d={`M ${center} ${center - innerRadius + 2} 
                  L ${center - 5} ${center - innerRadius + 10} 
                  L ${center - 1.5} ${center - innerRadius + 8}
                  L ${center - 1.5} ${center - innerRadius + 14}
                  L ${center + 1.5} ${center - innerRadius + 14}
                  L ${center + 1.5} ${center - innerRadius + 8}
                  L ${center + 5} ${center - innerRadius + 10} Z`}
              fill="#00e5ff"
              stroke="#66ffff"
              strokeWidth="1"
            />
          </g>
        )}

        {/* Center dot */}
        <circle
          cx={center}
          cy={center}
          r="3"
          fill="#444"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1"
        />

        {treadLabel ? (
          <text
            x={treadLabel.x}
            y={treadLabel.y}
            fill="#00d4aa"
            fontSize="7"
            fontFamily="Montserrat, sans-serif"
            fontWeight="700"
            textAnchor={treadLabel.anchor}
            dominantBaseline={treadLabel.baseline}
          >
            TREAD
          </text>
        ) : null}
        {userLabel ? (
          <text
            x={userLabel.x}
            y={userLabel.y}
            fill="#00e5ff"
            fontSize="7"
            fontFamily="Montserrat, sans-serif"
            fontWeight="700"
            textAnchor={userLabel.anchor}
            dominantBaseline={userLabel.baseline}
          >
            USER
          </text>
        ) : null}
        </g>
      </svg>
    </Box>
  )
}

// Platform grade in the bottom left of the tread panel. Roll is tread tilt X, pitch is tilt Y.
function GradeIndicator({ rollDeg = 0, pitchDeg = 0, scale = 1 }) {
  const ellipseRy = Math.max(4, Math.min(18 + pitchDeg * 1.1, 63))
  const rollVisual = Math.max(-16, Math.min(-rollDeg * 2, 16))
  const rollRad = rollVisual * Math.PI / 180
  const magnitude = Math.hypot(rollDeg, pitchDeg)
  const gradeOf = (degrees) => Math.tan(degrees * Math.PI / 180) * 100
  const grade = Math.hypot(gradeOf(rollDeg), gradeOf(pitchDeg))
  const unitX = magnitude > 0.1 ? rollDeg / magnitude : 0
  const unitY = magnitude > 0.1 ? -pitchDeg / magnitude : 0
  const rotatedX = unitX * Math.cos(rollRad) - unitY * Math.sin(rollRad)
  const rotatedY = unitX * Math.sin(rollRad) + unitY * Math.cos(rollRad)
  const reach = Math.max(58, ellipseRy) * 1.15
  const x1 = 75 + rotatedX * reach
  const y1 = 46 + rotatedY * reach
  const x2 = 75 - rotatedX * reach
  const y2 = 46 - rotatedY * reach
  const labelX = unitX * (58 + 11)
  const labelY = unitY * (ellipseRy + 11)
  const textX = 75 + labelX * Math.cos(rollRad) - labelY * Math.sin(rollRad)
  const textY = 46 + labelX * Math.sin(rollRad) + labelY * Math.cos(rollRad)
  const showGrade = magnitude >= 0.3

  const labelPad = 28

  return (
    <Box sx={{
      position: 'absolute',
      bottom: 4 - labelPad,
      left: 4 - labelPad,
      zIndex: 30,
      pointerEvents: 'none',
      overflow: 'visible',
      transform: `scale(${scale})`,
      transformOrigin: `${labelPad}px ${GRADE_HEIGHT + labelPad}px`,
    }}>
      <svg
        width={GRADE_WIDTH + labelPad * 2}
        height={GRADE_HEIGHT + labelPad * 2}
        viewBox={`0 0 ${150 + labelPad * 2} ${92 + labelPad * 2}`}
        overflow="visible"
        style={{ display: 'block' }}
      >
        <g transform={`translate(${labelPad}, ${labelPad})`}>
        <defs>
          <linearGradient id="gradeEllipseGrad" gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
            <stop offset="0%" stopColor="rgba(0,8,25,0.10)" />
            <stop offset="55%" stopColor="rgba(0,70,130,0.10)" />
            <stop offset="100%" stopColor="rgba(0,170,220,0.10)" />
          </linearGradient>
        </defs>
        <ellipse
          cx="75"
          cy="46"
          rx="65"
          ry="24"
          fill="rgba(0,0,0,0.45)"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth="1"
          transform={`rotate(${rollVisual}, 75, 46)`}
        />
        <ellipse
          cx="75"
          cy="46"
          rx="58"
          ry={ellipseRy}
          fill={showGrade ? 'url(#gradeEllipseGrad)' : 'rgba(0,25,45,0.10)'}
          stroke="rgba(0,210,255,0.35)"
          strokeWidth="1.5"
          transform={`rotate(${rollVisual}, 75, 46)`}
        />
        <circle cx="75" cy="46" r="2" fill="rgba(255,255,255,0.4)" />
        {showGrade ? (
          <text
            x={textX}
            y={textY}
            fill="#00e5ff"
            fontSize="9"
            fontFamily="Montserrat, sans-serif"
            fontWeight="700"
            textAnchor="middle"
            dominantBaseline="middle"
          >
            {`${grade.toFixed(1)}%`}
          </text>
        ) : null}
        <text
          x="75"
          y="90"
          fill="#00e5ff"
          fontSize="8"
          fontFamily="Montserrat, sans-serif"
          fontWeight="600"
          textAnchor="middle"
          opacity="0.8"
        >
          GRADE
        </text>
        </g>
      </svg>
    </Box>
  )
}

function DashboardTab({ live, party = null, dispatchState = '', idleGate = null }) {
  const [config, setConfig] = useState(null)
  const [treadmillState, setTreadmillState] = useState(null)
  const [userState, setUserState] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [apiConnected, setApiConnected] = useState(true)
  const [consecutiveFailures, setConsecutiveFailures] = useState(0)
  const [animationOffset, setAnimationOffset] = useState({ x: 0, y: 0, linearOffset: 0, directionAngle: 0 })
  const containerRef = useRef(null)
  const canvasContainerRef = useRef(null)
  const [dimensions, setDimensions] = useState({ width: 600, height: 600 })
  const animationRef = useRef(null)
  const lastTimeRef = useRef(performance.now())
  const treadmillStateRef = useRef(null)
  const lastNonZeroUserDirRef = useRef({ x: 0, y: 1 })
  const initialDimensionsRef = useRef(null)
  const hexScaleRef = useRef(TREAD_HEX_SCALE)
  const prevHexScaleRef = useRef(TREAD_HEX_SCALE)
  // Ratio of the current panel size to the first measured size. Browser zoom shrinks CSS pixels, so this tracks zoom.
  const counterZoom = initialDimensionsRef.current ? dimensions.width / initialDimensionsRef.current : 1.0

  // Session tracking state. Distance and time come from the machine stats, the same source as the local dashboard.
  const [vrMetersTraveled, setVrMetersTraveled] = useState(0)
  const [sessionTime, setSessionTime] = useState(0)
  const MAX_CONSECUTIVE_FAILURES = 5 // Show disconnected state after 5 consecutive failures

  // Fetch initial config
  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const { data, error } = await getConfig()
        if (error || !data?.tread) {
          setConfig({
            tread: { diameter_meters: REGULAR_TREAD_DIAMETER_M, safety_wall_thickness_meters: REGULAR_SAFETY_WALL_M },
          })
          setError(null)
        } else {
          setConfig(data)
          setError(null)
        }
      } finally {
        setLoading(false)
      }
    }
    fetchConfig()
  }, [])

  // Fetch telemetry (combined treadmill and user status)
  const fetchStatus = async () => {
    const { data, error: fetchError, noContent } = await getTelemetryCurrent()
    if (fetchError) {
      console.error('Dashboard fetch error:', fetchError)
      setConsecutiveFailures(prev => {
        const newCount = prev + 1
        if (newCount >= MAX_CONSECUTIVE_FAILURES) {
          setApiConnected(false)
        }
        return newCount
      })
    } else if (noContent) {
      // Server returned 204 - no data yet, not an error
      console.debug('Dashboard: Waiting for telemetry data...')
    } else if (data) {
      // Reset failure count
      setConsecutiveFailures(0)
      setApiConnected(true)
      // Map telemetry data to treadmill state format expected by UI
      if (data.tread) {
        const treadSpeed = data.tread.speed || 0
        const treadDir = data.tread.dir || { x: 0, y: 0 }
        setTreadmillState({
          treadVelocity: data.tread.vel,
          treadSpeed: treadSpeed,
          treadDirection: treadDir,
          treadTilt: data.tread.tilt,
          treadmillState: data.tread.state,
          avatarVirtualVelocity: data.avatar?.vel
        })
      }
      // Map telemetry data to user state format expected by UI
      if (data.user) {
        setUserState({
          userPosition: data.user.pos,
          userVelocity: data.user.vel,
          userFacingDirection: data.user.facing,
          userDirection: data.user.moveDir || data.user.facing,
          userSpeed: data.user.speed || 0,
          virtualSpeed: data.user.virtualSpeed || 0,
          userStatus: data.user.status,
          distanceFromCenter: data.user.dist,
          unboundedPosition: data.avatar?.pos,
          avatarVelocity: data.avatar?.vel,
        })
      }
    } else {
      console.warn('Dashboard: Unexpected state - no data, no error, no noContent flag')
    }
  }

  // Keep latest treadmill state in a ref so the animation loop doesn't restart on every poll
  useEffect(() => {
    treadmillStateRef.current = treadmillState
  }, [treadmillState])

  // Fetch telemetry periodically
  useEffect(() => {
    fetchStatus()
    const interval = setInterval(fetchStatus, 100) // 10 Hz, same as the local machine dashboard
    return () => clearInterval(interval)
  }, [])

  // The machine keeps this total for the session. A failed read or a safety stop leaves the last value in place.
  useEffect(() => {
    let mounted = true
    const pull = async () => {
      const { data } = await getTelemetryStats()
      if (!mounted || !data) return
      const distance = Number(data.avatar?.totalDistance)
      if (Number.isFinite(distance)) setVrMetersTraveled(distance)
      const duration = Number(data.session?.durationSec)
      if (Number.isFinite(duration)) setSessionTime(Math.floor(duration))
    }
    pull()
    const interval = setInterval(pull, 2000)
    return () => {
      mounted = false
      clearInterval(interval)
    }
  }, [])

  // Format session time as HH:MM:SS or MM:SS
  const formattedSessionTime = useMemo(() => {
    const hours = Math.floor(sessionTime / 3600)
    const minutes = Math.floor((sessionTime % 3600) / 60)
    const seconds = sessionTime % 60
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }, [sessionTime])

  // Animation loop for tread pattern - continuous scrolling based on tread direction and speed
  // IMPORTANT: this must not restart on every telemetry poll, so it reads treadmill state from a ref
  // Reads hexScaleRef each frame so tile size stays correct across browser zoom changes.
  useEffect(() => {
    if (!config) return

    const mod = (n, m) => ((n % m) + m) % m

    lastTimeRef.current = performance.now()

    const animate = (currentTime) => {
      const deltaTime = (currentTime - lastTimeRef.current) / 1000
      lastTimeRef.current = currentTime

      const state = treadmillStateRef.current
      const speed = state?.treadSpeed || 0
      const dirX = state?.treadDirection?.x || 0
      const dirY = state?.treadDirection?.y || 0
      // Bandit +Y is forward. Screen +Y is down, so the belt's Y motion is flipped.
      const svgVelX = dirX * speed
      const svgVelY = -dirY * speed

      setAnimationOffset(prev => {
        const hexScale = hexScaleRef.current
        const tileWidth = 90 * hexScale
        const tileHeight = 78 * hexScale
        const pixelsPerMeter = tileWidth
        const newX = mod(prev.x + svgVelX * pixelsPerMeter * deltaTime, tileWidth)
        const newY = mod(prev.y + svgVelY * pixelsPerMeter * deltaTime, tileHeight)
        return {
          ...prev,
          x: newX,
          y: newY
        }
      })

      animationRef.current = requestAnimationFrame(animate)
    }

    animationRef.current = requestAnimationFrame(animate)

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [config])

  // When the panel size changes, including browser zoom, keep the hex tile period in step with the offset.
  useEffect(() => {
    const newHexScale = TREAD_HEX_SCALE * counterZoom
    const oldHexScale = prevHexScaleRef.current
    if (newHexScale !== oldHexScale) {
      const ratio = newHexScale / oldHexScale
      setAnimationOffset(prev => ({ ...prev, x: prev.x * ratio, y: prev.y * ratio }))
      hexScaleRef.current = newHexScale
      prevHexScaleRef.current = newHexScale
    }
  }, [counterZoom])

  // Fit the tread graphic to the panel. The first measured size is the 100% baseline for counterZoom.
  useEffect(() => {
    const el = canvasContainerRef.current
    if (!el) return undefined
    const updateDimensions = () => {
      const rect = el.getBoundingClientRect()
      const width = Math.floor(rect.width)
      const height = Math.floor(rect.height)
      if (width < 80 || height < 80) return
      if (initialDimensionsRef.current === null) initialDimensionsRef.current = width
      setDimensions((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
    }
    updateDimensions()
    const observer = new ResizeObserver(updateDimensions)
    observer.observe(el)
    return () => observer.disconnect()
  }, [loading, apiConnected, config])

  // Calculate SVG dimensions based on config
  const svgConfig = useMemo(() => {
    if (!config?.tread) return null

    const treadDiameter = config.tread.diameter_meters
    const safetyWallThickness = config.tread.safety_wall_thickness_meters || REGULAR_SAFETY_WALL_M
    const outerDiameter = treadDiameter + (safetyWallThickness * 2)

    const availableSize = Math.min(dimensions.width, dimensions.height) - CIRCLE_PADDING * 2
    const scale = availableSize / outerDiameter

    const outerRadius = (outerDiameter / 2) * scale
    const innerRadius = (treadDiameter / 2) * scale

    return {
      outerRadius,
      innerRadius,
      scale,
      treadDiameter,
      safetyWallThickness,
      outerDiameter,
      centerX: dimensions.width / 2,
      centerY: dimensions.height / 2
    }
  }, [config, dimensions])

  const hexZoom = TREAD_HEX_SCALE * counterZoom

  const tweenedUserMeters = useTweenedPoint(
    Number(userState?.userPosition?.x),
    Number(userState?.userPosition?.y),
  )

  // User position in SVG coordinates, eased between telemetry samples.
  const userPosition = useMemo(() => {
    if (!tweenedUserMeters || !svgConfig) return null

    // Bandit +X is right and +Y is forward. SVG +Y is down.
    const x = tweenedUserMeters.x * svgConfig.scale
    const y = -tweenedUserMeters.y * svgConfig.scale

    return { x, y }
  }, [tweenedUserMeters, svgConfig])

  // Same priority as the local dashboard: avatar velocity, then body velocity, then facing.
  const userDirectionVectorForUi = useMemo(() => {
    const pickFromVelocity = (vel) => {
      const x = Number(vel?.x) || 0
      const y = Number(vel?.y) || 0
      const mag = Math.hypot(x, y)
      if (mag > 0.05) {
        const dir = { x: x / mag, y: y / mag }
        lastNonZeroUserDirRef.current = dir
        return dir
      }
      return null
    }
    const facing = userState?.userFacingDirection
    return (
      pickFromVelocity(treadmillState?.avatarVirtualVelocity) ||
      pickFromVelocity(userState?.userVelocity) ||
      (facing && (Math.abs(facing.x || 0) > 0.001 || Math.abs(facing.y || 0) > 0.001)
        ? { x: facing.x || 0, y: facing.y || 0 }
        : lastNonZeroUserDirRef.current)
    )
  }, [treadmillState?.avatarVirtualVelocity, userState?.userVelocity, userState?.userFacingDirection])

  // SVG rotation of the runner. The triangle points up, so 90° is added where it is drawn.
  const userDirectionAngle = useMemo(() => {
    const dirX = userDirectionVectorForUi?.x || 0
    const dirY = userDirectionVectorForUi?.y || 0
    if (Math.abs(dirX) < 0.001 && Math.abs(dirY) < 0.001) return 0
    return Math.atan2(-dirY, dirX) * 180 / Math.PI
  }, [userDirectionVectorForUi])
  const tweenedUserAngle = useTweenedAngle(userDirectionAngle)

  // Calculate tread direction arrow (shows which way tread is pushing the user)
  // The tread velocity vector points in the direction the user gets PUSHED
  // Arrow is positioned outside the tread area, pointing in the push direction
  const treadDirectionArrow = useMemo(() => {
    if (!treadmillState?.treadDirection || !svgConfig) return null

    const dirX = treadmillState.treadDirection.x || 0
    const dirY = treadmillState.treadDirection.y || 0
    const speed = treadmillState.treadSpeed || 0

    if (speed < 0.01) return null // Don't show arrow if not moving

    const heading = banditCompassDegrees({ x: dirX, y: dirY })
    if (heading == null) return null
    // Same heading as the corner gizmo: 0° is up, clockwise. SVG 0° is right.
    const angleSvg = (heading - 90) * Math.PI / 180

    // Arrow positioned outside the tread, pointing in the push direction
    const arrowLength = Math.min(speed * svgConfig.scale * 0.4, 60) + 30 // Min 30px, scaled by speed
    const tipRadius = svgConfig.outerRadius + 15 // Arrow tip just outside the outer circle

    // Position arrow so tip is outside the outer circle, pointing outward
    const endX = Math.cos(angleSvg) * tipRadius
    const endY = Math.sin(angleSvg) * tipRadius
    const startX = Math.cos(angleSvg) * (tipRadius - arrowLength)
    const startY = Math.sin(angleSvg) * (tipRadius - arrowLength)

    return {
      startX,
      startY,
      endX,
      endY,
      angleDeg: angleSvg * 180 / Math.PI
    }
  }, [treadmillState, svgConfig])

  // Calculate user direction arrow (shows which way user is facing/moving)
  // User and tread use the SAME coordinate system: +X=right, +Y=forward (Bandit coords)
  // The tread should move OPPOSITE to user direction to recenter them
  const userDirectionArrow = useMemo(() => {
    if (!userDirectionVectorForUi || !userState?.userSpeed || !svgConfig) return null

    const dirX = userDirectionVectorForUi.x || 0
    const dirY = userDirectionVectorForUi.y || 0
    const speed = userState.userSpeed || 0

    if (speed < 0.01) return null // Don't show arrow if not moving

    const heading = banditCompassDegrees({ x: dirX, y: dirY })
    if (heading == null) return null
    const angleSvg = (heading - 90) * Math.PI / 180

    // Arrow positioned outside the tread, pointing outward in user's movement direction
    const arrowLength = Math.min(speed * svgConfig.scale * 0.4, 60) + 30
    const tipRadius = svgConfig.outerRadius + 15

    const endX = Math.cos(angleSvg) * tipRadius
    const endY = Math.sin(angleSvg) * tipRadius
    const startX = Math.cos(angleSvg) * (tipRadius - arrowLength)
    const startY = Math.sin(angleSvg) * (tipRadius - arrowLength)

    return {
      startX,
      startY,
      endX,
      endY,
      angleDeg: angleSvg * 180 / Math.PI
    }
  }, [userDirectionVectorForUi, userState?.userSpeed, svgConfig])

  // Calculate warning zones based on user position and movement
  // warningZone: orange - user is in outer area (40-70% from center)
  // dangerZone: red - user is very close to edge (>70% from center) AND moving outward
  const { isWarningZone, isDangerZone } = useMemo(() => {
    if (!userState?.userPosition || !svgConfig) {
      return { isWarningZone: false, isDangerZone: false }
    }

    const posX = userState.userPosition.x || 0
    const posY = userState.userPosition.y || 0
    const dirX = userDirectionVectorForUi?.x || 0
    const dirY = userDirectionVectorForUi?.y || 0
    const speed = userState.userSpeed || 0

    // Calculate distance from center (in meters)
    const distanceFromCenter = Math.sqrt(posX * posX + posY * posY)

    // Tread radius in meters (from config)
    const treadRadius = (svgConfig.treadDiameter || 3) / 2
    const warningRadius = treadRadius * 0.4  // Warning zone starts at 40% of radius
    const dangerRadius = treadRadius * 0.7   // Danger zone starts at 70% of radius

    // Warning zone: user is in outer area (past 40% from center)
    const inWarningArea = distanceFromCenter >= warningRadius

    // Danger zone: user is very close to edge AND moving outward
    let inDangerZone = false
    if (distanceFromCenter >= dangerRadius && speed >= 0.05) {
      // Check if user is moving outward (toward edge)
      const posNorm = Math.sqrt(posX * posX + posY * posY) || 1
      const posUnitX = posX / posNorm
      const posUnitY = posY / posNorm

      // Dot product of movement direction and position direction
      const dotProduct = dirX * posUnitX + dirY * posUnitY
      inDangerZone = dotProduct > 0.2 // Moving outward
    }

    return {
      isWarningZone: inWarningArea && !inDangerZone,
      isDangerZone: inDangerZone
    }
  }, [userState, userDirectionVectorForUi, svgConfig])

  // Calculate speeds for display
  const speeds = useMemo(() => {
    const treadSpeed = treadmillState?.treadSpeed || 0
    const userSpeed = userState?.userSpeed || 0
    // Avatar speed is computed from avatar velocity magnitude (user + tread combined motion in VR)
    const avatarVelX = treadmillState?.avatarVirtualVelocity?.x || 0
    const avatarVelY = treadmillState?.avatarVirtualVelocity?.y || 0
    const avatarSpeed = Math.sqrt(avatarVelX * avatarVelX + avatarVelY * avatarVelY)
    const vrSpeed = userState?.virtualSpeed || 0

    return { treadSpeed, userSpeed, avatarSpeed, vrSpeed }
  }, [treadmillState, userState])

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    )
  }

  if (error) {
    return (
      <Box display="flex" flexDirection="column" justifyContent="center" alignItems="center" minHeight="400px" gap={2}>
        <Alert severity="error" sx={{ mb: 2 }}>
          Error loading configuration: {error}
        </Alert>
        <Button variant="contained" onClick={() => window.location.reload()} startIcon={<RefreshIcon />}>
          Retry
        </Button>
      </Box>
    )
  }

  if (!apiConnected) {
    return (
      <Box display="flex" flexDirection="column" justifyContent="center" alignItems="center" minHeight="400px" gap={2}>
        <Alert severity="error" sx={{ maxWidth: 500 }}>
          <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
            Connection Lost
          </Typography>
          <Typography variant="body2">
            Unable to connect to Bandit Arena API. Please ensure the bandit_arena service is running.
          </Typography>
        </Alert>
        <Button
          variant="contained"
          onClick={() => {
            setConsecutiveFailures(0)
            setApiConnected(true)
            fetchStatus()
          }}
          startIcon={<RefreshIcon />}
        >
          Retry Connection
        </Button>
      </Box>
    )
  }

  if (!svgConfig) {
    return (
      <Alert severity="warning" sx={{ mb: 2 }}>
        Treadmill configuration not available
      </Alert>
    )
  }

  return (
    <Box
      ref={containerRef}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        p: 0,
        m: 0
      }}
    >
      {/* One stats row: meters left, current player/media right; wraps only when narrow */}
      <Box
        sx={{
          px: 2,
          py: 1,
          zIndex: 10,
          display: 'flex',
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          columnGap: 3,
          rowGap: 1,
          flexShrink: 0,
          width: '100%',
          background: 'linear-gradient(180deg, rgba(30,35,40,1) 0%, rgba(24,28,32,1) 100%)'
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: { xs: 1.5, md: 3 },
            flex: '1 1 420px',
            minWidth: 0,
          }}
        >
          <SpeedMeter
            label="AVATAR SPEED"
            value={speeds.avatarSpeed}
            maxValue={6}
            color="#00e5ff"
            glowColor="rgba(0,229,255,0.5)"
          />
          <SpeedMeter
            label="TREAD SPEED"
            value={speeds.treadSpeed}
            maxValue={6}
            color="#00d4aa"
            glowColor="rgba(0,212,170,0.5)"
          />
          <SessionStat
            label="DISTANCE TRAVELLED"
            value={vrMetersTraveled >= 1000
              ? `${(vrMetersTraveled / 1000).toFixed(2)} km`
              : `${vrMetersTraveled.toFixed(1)} m`}
            color="#00d4aa"
          />
          <SessionStat
            label="SESSION TIME"
            value={formattedSessionTime}
            color="#00e5ff"
          />
        </Box>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            flex: '0 1 auto',
            minWidth: 0,
            ml: 'auto',
          }}
        >
          <DashboardStatusBar live={live} treadmillState={treadmillState?.treadmillState} party={party} />
        </Box>
      </Box>

      {!userState && !treadmillState ? (
        <Alert severity="info" data-testid="machine-dashboard-waiting">
          No telemetry from this machine yet. Speed, position, and the trail update when samples arrive.
        </Alert>
      ) : null}

      {/* Two Column Viewers */}
      <Box sx={{ display: 'flex', flexGrow: 1, minHeight: 0 }}>
        {/* Left Column - Treadmill Viewer */}
        <Box
          ref={canvasContainerRef}
          sx={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            p: 0,
            backgroundColor: 'transparent',
            position: 'relative',
            height: '100%',
            overflow: 'visible',
            borderRight: 1,
            borderColor: 'divider'
          }}
        >
          <svg
            width={dimensions.width}
            height={dimensions.height}
            viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
          >
            <defs>
              {/* Radial gradient for safety wall - very dark PVC look */}
              <radialGradient id="safetyWallGradient" cx="50%" cy="50%" r="50%">
                <stop offset="70%" stopColor="#0a0a0a" />
                <stop offset="85%" stopColor="#050505" />
                <stop offset="100%" stopColor="#0a0a0a" />
              </radialGradient>

              {/* Linear gradient for inflatable 3D effect - darker */}
              <linearGradient id="inflatableHighlight" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#151515" />
                <stop offset="30%" stopColor="#0a0a0a" />
                <stop offset="70%" stopColor="#050505" />
                <stop offset="100%" stopColor="#0a0a0a" />
              </linearGradient>

              {/* Tread surface gradient - pure black */}
              <radialGradient id="treadSurfaceGradient" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#010101" />
                <stop offset="100%" stopColor="#010101" />
              </radialGradient>

              {/* Clip path for tread surface */}
              <clipPath id="treadClip">
                <circle cx={svgConfig.centerX} cy={svgConfig.centerY} r={svgConfig.innerRadius} />
              </clipPath>

              {/* Hexagonal tread pattern - larger hexagons */}
              {/* NOTE: patternUnits=userSpaceOnUse anchors the pattern to SVG user space.
                To animate/scroll it, we must change patternTransform (not move the rect). */}
              <pattern
                id="hexPattern"
                width={90 * hexZoom}
                height={78 * hexZoom}
                patternUnits="userSpaceOnUse"
                patternTransform={`translate(${animationOffset.x} ${animationOffset.y})`}
              >
                <g fill="none" stroke="#0f0f0f" strokeWidth={8 * hexZoom}>
                  <polygon points={`${45 * hexZoom},0 ${90 * hexZoom},${22.5 * hexZoom} ${90 * hexZoom},${55.5 * hexZoom} ${45 * hexZoom},${78 * hexZoom} 0,${55.5 * hexZoom} 0,${22.5 * hexZoom}`} />
                </g>
              </pattern>

              {/* Animation for warning ring pulses */}
              <style>{`
              @keyframes pulseOrange {
                0% { opacity: 0.4; stroke-width: 20; }
                100% { opacity: 0.7; stroke-width: 28; }
              }
              @keyframes pulseRed {
                0% { opacity: 0.5; stroke-width: 25; }
                100% { opacity: 0.85; stroke-width: 35; }
              }
              @keyframes flashRed {
                0%, 100% { fill: rgba(255, 0, 0, 0.15); }
                50% { fill: rgba(255, 0, 0, 0.35); }
              }
            `}</style>
            </defs>

            {/* Background - matches tab area background.default */}
            <rect width="100%" height="100%" fill="#181c20" />

            {/* Outer circle - outside edge of safety inflatable */}
            <circle
              cx={svgConfig.centerX}
              cy={svgConfig.centerY}
              r={svgConfig.outerRadius}
              fill="url(#inflatableHighlight)"
              stroke="#151515"
              strokeWidth="2"
            />

            {/* Safety wall ring - the inflatable barrier */}
            <circle
              cx={svgConfig.centerX}
              cy={svgConfig.centerY}
              r={(svgConfig.outerRadius + svgConfig.innerRadius) / 2}
              fill="none"
              stroke="url(#safetyWallGradient)"
              strokeWidth={svgConfig.outerRadius - svgConfig.innerRadius}
              opacity="0.9"
            />

            {/* Warning ring - orange transparent ring when user in outer area */}
            {isWarningZone && (
              <>
                <circle
                  cx={svgConfig.centerX}
                  cy={svgConfig.centerY}
                  r={svgConfig.innerRadius - 12}
                  fill="none"
                  stroke="rgba(255, 165, 0, 0.5)"
                  strokeWidth="24"
                  style={{
                    animation: 'pulseOrange 1s ease-in-out infinite alternate'
                  }}
                />
                {/* Warning status text */}
                <text
                  x={svgConfig.centerX}
                  y={svgConfig.centerY - svgConfig.innerRadius + 40}
                  fill="#ffa500"
                  fontSize="16"
                  fontFamily="Montserrat, sans-serif"
                  fontWeight="bold"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  filter="drop-shadow(0 0 4px rgba(255, 165, 0, 0.8))"
                >
                  ⚠ WARNING ZONE
                </text>
              </>
            )}

            {/* Danger warning ring - red transparent ring when user heading toward wall */}
            {isDangerZone && (
              <>
                {/* Full tread flash background */}
                <circle
                  cx={svgConfig.centerX}
                  cy={svgConfig.centerY}
                  r={svgConfig.innerRadius}
                  fill="rgba(255, 0, 0, 0.2)"
                  style={{
                    animation: 'flashRed 0.3s ease-in-out infinite'
                  }}
                />
                <circle
                  cx={svgConfig.centerX}
                  cy={svgConfig.centerY}
                  r={svgConfig.innerRadius - 15}
                  fill="none"
                  stroke="rgba(255, 0, 0, 0.6)"
                  strokeWidth="30"
                  style={{
                    animation: 'pulseRed 0.4s ease-in-out infinite alternate'
                  }}
                />
                {/* Barrier alert text */}
                <text
                  x={svgConfig.centerX}
                  y={svgConfig.centerY - svgConfig.innerRadius + 40}
                  fill="#ff4444"
                  fontSize="18"
                  fontFamily="Montserrat, sans-serif"
                  fontWeight="bold"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  filter="drop-shadow(0 0 6px rgba(255, 0, 0, 0.9))"
                >
                  🚨 BARRIER ALERT
                </text>
              </>
            )}

            {/* Inner circle - tread surface */}
            <circle
              cx={svgConfig.centerX}
              cy={svgConfig.centerY}
              r={svgConfig.innerRadius}
              fill="url(#treadSurfaceGradient)"
              stroke="#3a3a3a"
              strokeWidth="2"
            />

            {/* Tread pattern - hexagonal pattern animated in tread direction */}
            <g clipPath="url(#treadClip)">
              {/* Animated hexagonal pattern - offset based on accumulated X,Y velocity */}
              {/* Uses independent X,Y offsets to avoid jumping when direction changes */}
              <rect
                x={svgConfig.centerX - svgConfig.innerRadius * 1.5}
                y={svgConfig.centerY - svgConfig.innerRadius * 1.5}
                width={svgConfig.innerRadius * 3}
                height={svgConfig.innerRadius * 3}
                fill="url(#hexPattern)"
                opacity="0.6"
              />
            </g>

            {/* Center reference point */}
            <circle
              cx={svgConfig.centerX}
              cy={svgConfig.centerY}
              r="4"
              fill="#666666"
            />

            {/* User position indicator. An empty ready deck stays a ring with no rider marker. */}
            {userPosition && showDeckAvatar({
              userStatus: userState?.userStatus ?? live?.machine?.sample?.user?.status,
              dispatchState,
            }) && (() => {
              const shoulderRadius = (USER_SHOULDER_WIDTH_M / 2) * svgConfig.scale
              const markerRadius = shoulderRadius / 2
              const tip = markerRadius * 1.8
              const baseX = markerRadius * 0.6
              const baseY = markerRadius * 0.8
              return (
              <g transform={`translate(${svgConfig.centerX + userPosition.x}, ${svgConfig.centerY + userPosition.y})`}>
                <circle
                  cx={0}
                  cy={0}
                  r={shoulderRadius}
                  fill="rgba(77, 182, 196, 0.3)"
                />
                <circle
                  cx={0}
                  cy={0}
                  r={markerRadius}
                  fill="#4db6c4"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <polygon
                  points={`0,${-tip} ${-baseX},${-baseY} ${baseX},${-baseY}`}
                  fill="#ffffff"
                  opacity="0.9"
                  transform={`rotate(${tweenedUserAngle + 90})`}
                />
              </g>
              )
            })()}

            {/* Tread Movement label */}
            <text
              x={svgConfig.centerX}
              y={20}
              fill="#888"
              fontSize="14"
              fontFamily="Montserrat, sans-serif"
              fontWeight="600"
              textAnchor="middle"
              letterSpacing="1"
            >
              TREAD MOVEMENT
            </text>

          </svg>

          {/* Compass overlay in upper left corner */}
          <DirectionCompass
            treadDirection={treadmillState?.treadDirection}
            userDirection={userDirectionVectorForUi}
            treadSpeed={speeds.treadSpeed}
            scale={COMPASS_SCALE * counterZoom}
          />
          <GradeIndicator
            rollDeg={treadmillState?.treadTilt?.x || 0}
            pitchDeg={treadmillState?.treadTilt?.y || 0}
            scale={GRADE_SCALE * counterZoom}
          />
        </Box>

        {/* Right Column - VR Position Viewer */}
        {idleGate ? <IdleGateChecklist rows={idleGate} /> : <VRPositionViewer userState={userState} />}
      </Box>
    </Box>
  )
}

/*
 * VR POSITION: 60fps dead-reckoning + Catmull-Rom trail.
 * Telemetry (~irregular) only updates velocity/auth position via pushUpdate.
 * RAF integrates velocity, spring-blends corrections, and mutates SVG attrs directly
 * (no React setState in the frame loop).
 */
function VRPositionViewer({ userState }) {
  const containerRef = useRef(null)
  const pathRef = useRef(null)
  const markerRef = useRef(null)
  const haloRef = useRef(null)
  const gridRef = useRef(null)
  const scaleBarRef = useRef(null)
  const ageRef = useRef(null)
  const titleRef = useRef(null)
  const trackerRef = useRef(null)
  const sizeRef = useRef({ width: 600, height: 600 })
  const initialWidthRef = useRef(null)
  const [dimensions, setDimensions] = useState({ width: 600, height: 600 })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return undefined
    const updateDimensions = () => {
      const rect = el.getBoundingClientRect()
      const width = Math.floor(rect.width)
      const height = Math.floor(rect.height)
      if (width < 80 || height < 80) return
      if (initialWidthRef.current === null) initialWidthRef.current = width
      sizeRef.current = { width, height }
      setDimensions((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
      trackerRef.current?.resize()

      const baseline = initialWidthRef.current || width
      const counterZoom = width / baseline
      const iconSize = BASELINE_ICON_PX * RIGHT_USER_ICON_SCALE * counterZoom
      if (haloRef.current) haloRef.current.setAttribute('r', String(iconSize * 2))
      if (markerRef.current) {
        markerRef.current.setAttribute('r', String(iconSize))
        markerRef.current.setAttribute('stroke-width', String(Math.max(1.5, iconSize / 5)))
      }
      if (pathRef.current) {
        pathRef.current.setAttribute('stroke-width', String(Math.max(1.5, iconSize / 5)))
      }
      if (titleRef.current) titleRef.current.setAttribute('x', String(width / 2))
      if (ageRef.current) {
        ageRef.current.setAttribute('x', String(width - 10))
      }
    }
    updateDimensions()
    const observer = new ResizeObserver(updateDimensions)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!pathRef.current || !markerRef.current || !haloRef.current) return undefined
    const tracker = new SmoothVRTracker({
      pathEl: pathRef.current,
      markerEl: markerRef.current,
      haloEl: haloRef.current,
      gridEl: gridRef.current,
      scaleBarEl: scaleBarRef.current,
      ageEl: ageRef.current,
      getSize: () => sizeRef.current,
    })
    trackerRef.current = tracker
    tracker.start()
    return () => {
      tracker.stop()
      trackerRef.current = null
    }
  }, [])

  // Ingest irregular telemetry — never animate packet-to-packet in React.
  useEffect(() => {
    const x = Number(userState?.unboundedPosition?.x)
    const y = Number(userState?.unboundedPosition?.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    const vx = Number(userState?.avatarVelocity?.x)
    const vy = Number(userState?.avatarVelocity?.y)
    trackerRef.current?.pushUpdate({
      x,
      y,
      vx: Number.isFinite(vx) ? vx : undefined,
      vy: Number.isFinite(vy) ? vy : undefined,
      timestamp: performance.now(),
    })
  }, [
    userState?.unboundedPosition?.x,
    userState?.unboundedPosition?.y,
    userState?.avatarVelocity?.x,
    userState?.avatarVelocity?.y,
  ])

  const counterZoom = initialWidthRef.current ? dimensions.width / initialWidthRef.current : 1
  const iconSize = BASELINE_ICON_PX * RIGHT_USER_ICON_SCALE * counterZoom

  return (
    <Box
      ref={containerRef}
      sx={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 0,
        backgroundColor: 'transparent',
        position: 'relative',
        height: '100%',
      }}
    >
      <svg
        width={dimensions.width}
        height={dimensions.height}
        viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
      >
        <rect width="100%" height="100%" fill="#181c20" />
        <g ref={gridRef} />
        <path
          ref={pathRef}
          d=""
          fill="none"
          stroke="#4db6c4"
          strokeWidth={Math.max(1.5, iconSize / 5)}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.75"
        />
        <circle
          ref={haloRef}
          cx={dimensions.width / 2}
          cy={dimensions.height / 2}
          r={iconSize * 2}
          fill="rgba(77, 182, 196, 0.25)"
        />
        <circle
          ref={markerRef}
          cx={dimensions.width / 2}
          cy={dimensions.height / 2}
          r={iconSize}
          fill="#4db6c4"
          stroke="#ffffff"
          strokeWidth={Math.max(1.5, iconSize / 5)}
        />
        <text
          ref={titleRef}
          x={dimensions.width / 2}
          y={20}
          fill="#888"
          fontSize="14"
          fontFamily="Montserrat, sans-serif"
          fontWeight="600"
          textAnchor="middle"
          letterSpacing="1"
        >
          VR POSITION
        </text>
        <path ref={scaleBarRef} d="" stroke="#666" strokeWidth="2" fill="none" />
        <text
          x={dimensions.width - 80}
          y={dimensions.height - 15}
          fill="#666"
          fontSize="10"
          fontFamily="monospace"
          textAnchor="middle"
        >
          1m
        </text>
        <text
          ref={ageRef}
          x={dimensions.width - 10}
          y={20}
          fill="#555"
          fontSize="10"
          fontFamily="monospace"
          textAnchor="end"
        />
      </svg>
    </Box>
  )
}

export default DashboardTab
