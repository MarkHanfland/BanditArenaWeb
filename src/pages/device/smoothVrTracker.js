/** Max trail age kept for the VR path (matches rolling history window). */
export const VR_TRAIL_MAX_AGE_MS = 3 * 60 * 1000
export const VR_VIEW_MIN_SIZE_M = 10
export const VR_GRID_SPACING_M = 1
export const VR_GRID_MAJOR_EVERY = 5
/** Velocity blend τ — smooth accel/decel when packets change speed/heading. */
export const VR_VEL_TAU_S = 0.18
/** Position correction τ — absorb late/irregular packet jitter without snaps. */
export const VR_POS_TAU_S = 0.25
/** Camera pan/zoom blend τ — dampens bounding-box wobble as the trail grows. */
export const VR_VIEW_TAU_S = 0.3
/** Quantize fitted view size so tiny expansions don't thrash the grid. */
export const VR_VIEW_SIZE_STEP_M = 0.5
/** Minimum world-space spacing between spline control points (meters). */
export const VR_MIN_SAMPLE_DIST_M = 0.08
/** Skip appending a live tip that coincides with the last trail sample (screen px). */
export const VR_TIP_DUP_EPS_PX = 0.5

/**
 * Centripetal-style Catmull-Rom → SVG cubic Bézier commands.
 * Always ends at the last point (live marker).
 */
export function buildCatmullRomPath(pts, tension = 0.5) {
  if (!pts?.length) return ''
  const n = (v) => Number(v).toFixed(1)
  if (pts.length === 1) return `M ${n(pts[0].x)} ${n(pts[0].y)}`
  let d = `M ${n(pts[0].x)} ${n(pts[0].y)}`
  const t = tension * 2
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i === 0 ? i : i - 1]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1]
    const cp1x = p1.x + ((p2.x - p0.x) / 6) * t
    const cp1y = p1.y + ((p2.y - p0.y) / 6) * t
    const cp2x = p2.x - ((p3.x - p1.x) / 6) * t
    const cp2y = p2.y - ((p3.y - p1.y) / 6) * t
    d += ` C ${n(cp1x)} ${n(cp1y)}, ${n(cp2x)} ${n(cp2y)}, ${n(p2.x)} ${n(p2.y)}`
  }
  return d
}

export function project(worldX, worldY, view) {
  return {
    x: (worldX - view.viewCenterX) * view.scale + view.centerX,
    y: -(worldY - view.viewCenterY) * view.scale + view.centerY,
  }
}

/** Raw fitted view for the current trail + tip (may snap frame-to-frame). */
export function computeTargetView(trail, renderPos, panelWidth, panelHeight, paddingPx = 24) {
  let minX = renderPos.x
  let maxX = renderPos.x
  let minY = renderPos.y
  let maxY = renderPos.y
  for (const p of trail) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  const rangeX = maxX - minX || 1
  const rangeY = maxY - minY || 1
  const padX = Math.max(2, rangeX * 0.15)
  const padY = Math.max(2, rangeY * 0.15)
  minX -= padX
  maxX += padX
  minY -= padY
  maxY += padY
  const rawSize = Math.max(maxX - minX, maxY - minY, VR_VIEW_MIN_SIZE_M)
  // Quantize so sub-step expansions don't constantly rebuild the grid.
  const viewSize = Math.ceil(rawSize / VR_VIEW_SIZE_STEP_M) * VR_VIEW_SIZE_STEP_M
  const available = Math.min(panelWidth, panelHeight) - paddingPx * 2
  const scale = available > 0 ? available / viewSize : 1
  return {
    scale,
    viewSize,
    viewCenterX: (minX + maxX) / 2,
    viewCenterY: (minY + maxY) / 2,
    centerX: panelWidth / 2,
    centerY: panelHeight / 2,
    minX,
    maxX,
    minY,
    maxY,
  }
}

/** Exponentially blend a smoothed camera toward the fitted target view. */
export function blendView(current, target, dt, tauS = VR_VIEW_TAU_S) {
  if (!current) return { ...target }
  const alpha = 1 - Math.exp(-Math.max(0, dt) / Math.max(1e-3, tauS))
  const lerp = (a, b) => a + (b - a) * alpha
  const viewSize = lerp(current.viewSize, target.viewSize)
  const viewCenterX = lerp(current.viewCenterX, target.viewCenterX)
  const viewCenterY = lerp(current.viewCenterY, target.viewCenterY)
  // target.scale = available/target.viewSize → blended scale = available/viewSize
  const scale = target.scale * (target.viewSize / Math.max(viewSize, 1e-6))
  const half = viewSize / 2
  return {
    scale,
    viewSize,
    viewCenterX,
    viewCenterY,
    centerX: target.centerX,
    centerY: target.centerY,
    minX: viewCenterX - half,
    maxX: viewCenterX + half,
    minY: viewCenterY - half,
    maxY: viewCenterY + half,
  }
}

/**
 * 60fps dead-reckoning VR trail controller.
 * Network ingestion (pushUpdate) is decoupled from RAF rendering; SVG attrs are mutated
 * directly — never via React setState inside the frame loop.
 */
export class SmoothVRTracker {
  constructor({
    pathEl,
    markerEl,
    haloEl,
    gridEl,
    scaleBarEl,
    ageEl,
    getSize,
    maxTrailAgeMs = VR_TRAIL_MAX_AGE_MS,
    velTauS = VR_VEL_TAU_S,
    posTauS = VR_POS_TAU_S,
    viewTauS = VR_VIEW_TAU_S,
    minSampleDistM = VR_MIN_SAMPLE_DIST_M,
  }) {
    this.pathEl = pathEl
    this.markerEl = markerEl
    this.haloEl = haloEl
    this.gridEl = gridEl
    this.scaleBarEl = scaleBarEl
    this.ageEl = ageEl
    this.getSize = getSize
    this.maxTrailAgeMs = maxTrailAgeMs
    this.velTauS = velTauS
    this.posTauS = posTauS
    this.viewTauS = viewTauS
    this.minSampleDistM = minSampleDistM

    this.targetPos = { x: 0, y: 0 }
    this.renderPos = { x: 0, y: 0 }
    this.targetVel = { vx: 0, vy: 0 }
    this.currentVel = { vx: 0, vy: 0 }
    this.trail = []
    this.smoothedView = null
    this.lastPacketTime = null
    this.lastAuth = null
    this.lastFrameTime = performance.now()
    this.lastAgeWrite = 0
    this.lastGridKey = ''
    this.gridPaths = null
    this.rafId = null
    this.started = false
    this.hasFix = false
  }

  /**
   * Irregular telemetry packet (~0.1–1s). Accepts authoritative position + velocity,
   * or speed/direction (radians, 0 = +X).
   */
  pushUpdate(packet) {
    if (!packet) return
    const now = Number.isFinite(packet.timestamp) ? packet.timestamp : performance.now()
    let vx = Number(packet.vx)
    let vy = Number(packet.vy)

    if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
      const speed = Number(packet.speed)
      const direction = Number(packet.direction)
      if (Number.isFinite(speed) && Number.isFinite(direction)) {
        vx = Math.cos(direction) * speed
        vy = Math.sin(direction) * speed
      } else if (
        this.lastAuth
        && Number.isFinite(packet.x)
        && Number.isFinite(packet.y)
        && this.lastPacketTime != null
      ) {
        const dtSec = Math.max(1e-3, Math.min((now - this.lastPacketTime) / 1000, 3))
        vx = (packet.x - this.lastAuth.x) / dtSec
        vy = (packet.y - this.lastAuth.y) / dtSec
      } else {
        vx = this.targetVel.vx
        vy = this.targetVel.vy
      }
    }

    this.targetVel = { vx, vy }

    if (Number.isFinite(packet.x) && Number.isFinite(packet.y)) {
      // Authoritative sample becomes the correction target (no hard snap of renderPos).
      this.targetPos = { x: packet.x, y: packet.y }
      this.lastAuth = { x: packet.x, y: packet.y }
      if (!this.hasFix) {
        this.renderPos = { x: packet.x, y: packet.y }
        this.currentVel = { vx, vy }
        this.trail = [{ x: packet.x, y: packet.y, time: now }]
        this.hasFix = true
      }
    } else if (!this.hasFix && Number.isFinite(vx) && Number.isFinite(vy)) {
      // Speed/direction-only stream: start at (0,0) and dead-reckon from velocity.
      this.currentVel = { vx, vy }
      this.trail = [{ x: this.renderPos.x, y: this.renderPos.y, time: now }]
      this.hasFix = true
    }

    this.lastPacketTime = now
  }

  start() {
    if (this.rafId != null) return
    this.started = true
    this.lastFrameTime = performance.now()
    const loop = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - this.lastFrameTime) / 1000))
      this.lastFrameTime = now
      this.update(dt, now)
      this.rafId = requestAnimationFrame(loop)
    }
    this.rafId = requestAnimationFrame(loop)
  }

  stop() {
    this.started = false
    if (this.rafId != null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
  }

  resize() {
    // Next frame recomputes view/grid from getSize().
    this.lastGridKey = ''
    this.smoothedView = null
  }

  update(dt, now) {
    if (!this.hasFix) return

    const velBlend = 1 - Math.exp(-dt / this.velTauS)
    this.currentVel.vx += (this.targetVel.vx - this.currentVel.vx) * velBlend
    this.currentVel.vy += (this.targetVel.vy - this.currentVel.vy) * velBlend

    // Dead-reckon authoritative prediction and smoothed render tip.
    this.targetPos.x += this.targetVel.vx * dt
    this.targetPos.y += this.targetVel.vy * dt
    this.renderPos.x += this.currentVel.vx * dt
    this.renderPos.y += this.currentVel.vy * dt

    const posBlend = 1 - Math.exp(-dt / this.posTauS)
    this.renderPos.x += (this.targetPos.x - this.renderPos.x) * posBlend
    this.renderPos.y += (this.targetPos.y - this.renderPos.y) * posBlend

    const lastPt = this.trail[this.trail.length - 1]
    const dist = lastPt
      ? Math.hypot(this.renderPos.x - lastPt.x, this.renderPos.y - lastPt.y)
      : this.minSampleDistM
    if (!lastPt || dist >= this.minSampleDistM) {
      this.trail.push({ x: this.renderPos.x, y: this.renderPos.y, time: now })
    }

    const cutoff = now - this.maxTrailAgeMs
    while (this.trail.length > 2 && this.trail[0].time < cutoff) {
      this.trail.shift()
    }

    const { width, height } = this.getSize()
    if (width < 80 || height < 80) return

    const targetView = computeTargetView(this.trail, this.renderPos, width, height)
    this.smoothedView = blendView(this.smoothedView, targetView, dt, this.viewTauS)
    const view = this.smoothedView

    this.drawGrid(view, width, height)
    this.drawScaleBar(view, width, height)

    const tip = project(this.renderPos.x, this.renderPos.y, view)
    this.markerEl.setAttribute('cx', tip.x.toFixed(2))
    this.markerEl.setAttribute('cy', tip.y.toFixed(2))
    this.haloEl.setAttribute('cx', tip.x.toFixed(2))
    this.haloEl.setAttribute('cy', tip.y.toFixed(2))

    const renderPoints = this.trail.map((p) => {
      const s = project(p.x, p.y, view)
      return { x: s.x, y: s.y, time: p.time }
    })
    // Avoid a zero-length final segment that collapses the Catmull-Rom tangent.
    const lastScreenPt = renderPoints[renderPoints.length - 1]
    if (
      !lastScreenPt
      || Math.hypot(tip.x - lastScreenPt.x, tip.y - lastScreenPt.y) > VR_TIP_DUP_EPS_PX
    ) {
      renderPoints.push({ x: tip.x, y: tip.y, time: now })
    }
    this.pathEl.setAttribute('d', buildCatmullRomPath(renderPoints))

    if (this.ageEl && now - this.lastAgeWrite > 500) {
      this.lastAgeWrite = now
      const ageS = this.trail.length > 0 ? Math.round((now - this.trail[0].time) / 1000) : 0
      this.ageEl.textContent = ageS > 0 ? `${ageS}s trail` : ''
    }
  }

  drawScaleBar(view, width, height) {
    if (!this.scaleBarEl) return
    const x0 = width - 80
    const y0 = height - 30
    const x1 = x0 + view.scale
    this.scaleBarEl.setAttribute(
      'd',
      `M ${x0} ${y0} L ${x1} ${y0} M ${x0} ${y0 - 5} L ${x0} ${y0 + 5} M ${x1} ${y0 - 5} L ${x1} ${y0 + 5}`,
    )
    const label = this.scaleBarEl.nextElementSibling
    if (label && label.tagName === 'text') {
      label.setAttribute('x', String((x0 + x1) / 2))
      label.setAttribute('y', String(y0 + 15))
    }
  }

  ensureGridPaths() {
    if (this.gridPaths || !this.gridEl) return
    const ns = 'http://www.w3.org/2000/svg'
    while (this.gridEl.firstChild) this.gridEl.removeChild(this.gridEl.firstChild)
    const make = (stroke, width) => {
      const el = document.createElementNS(ns, 'path')
      el.setAttribute('fill', 'none')
      el.setAttribute('stroke', stroke)
      el.setAttribute('stroke-width', String(width))
      el.setAttribute('d', '')
      this.gridEl.appendChild(el)
      return el
    }
    // Batch: minor / major / origin — 3 nodes instead of dozens.
    this.gridPaths = {
      minor: make('#252525', 1),
      major: make('#3a3a3a', 1.5),
      origin: make('#4a4a4a', 2),
    }
  }

  drawGrid(view, width, height) {
    if (!this.gridEl) return
    this.ensureGridPaths()
    const key = [
      view.viewCenterX.toFixed(2),
      view.viewCenterY.toFixed(2),
      view.viewSize.toFixed(2),
      width,
      height,
    ].join('|')
    if (key === this.lastGridKey) return
    this.lastGridKey = key

    const spacing = VR_GRID_SPACING_M
    const startX = Math.floor(view.minX / spacing) * spacing
    const endX = Math.ceil(view.maxX / spacing) * spacing
    const startY = Math.floor(view.minY / spacing) * spacing
    const endY = Math.ceil(view.maxY / spacing) * spacing
    let minor = ''
    let major = ''
    let origin = ''

    for (let x = startX; x <= endX + spacing * 0.5; x += spacing) {
      const p = project(x, 0, view)
      const isOrigin = Math.abs(x) < 1e-9
      const isMajor = Math.abs(x % (spacing * VR_GRID_MAJOR_EVERY)) < 1e-9 || isOrigin
      const seg = `M ${p.x.toFixed(1)} 0 L ${p.x.toFixed(1)} ${height} `
      if (isOrigin) origin += seg
      else if (isMajor) major += seg
      else minor += seg
    }
    for (let y = startY; y <= endY + spacing * 0.5; y += spacing) {
      const p = project(0, y, view)
      const isOrigin = Math.abs(y) < 1e-9
      const isMajor = Math.abs(y % (spacing * VR_GRID_MAJOR_EVERY)) < 1e-9 || isOrigin
      const seg = `M 0 ${p.y.toFixed(1)} L ${width} ${p.y.toFixed(1)} `
      if (isOrigin) origin += seg
      else if (isMajor) major += seg
      else minor += seg
    }

    this.gridPaths.minor.setAttribute('d', minor)
    this.gridPaths.major.setAttribute('d', major)
    this.gridPaths.origin.setAttribute('d', origin)
  }
}
