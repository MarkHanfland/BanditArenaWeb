/** G-220 / FR-SW-SVC-017: what a Fleet Administrator's model form sends. */

/** The preset version body for a speed or limits change, or the first problem with the form. */
export function presetChange(model, form) {
  const body = {}
  if (form.maxSpeedMps !== '' && Number(form.maxSpeedMps) !== Number(model.maxSpeedMps)) {
    const mps = Number(form.maxSpeedMps)
    if (!Number.isFinite(mps)) return { error: 'Top speed must be a number' }
    body.maxSpeedMps = mps
  }
  const eligibility = {}
  for (const key of ['minHeightM', 'maxHeightM', 'maxWeightKg', 'minAge']) {
    if (form[key] === '' || Number(form[key]) === Number(model.eligibility?.[key])) continue
    const value = Number(form[key])
    if (!Number.isFinite(value)) return { error: `${key} must be a number` }
    eligibility[key] = key === 'minAge' ? Math.round(value) : value
  }
  if (Object.keys(eligibility).length) body.eligibility = eligibility
  if (!Object.keys(body).length) return { error: 'Nothing changed' }
  return { body }
}

/**
 * G-220: the option body for one option of a model ("values" typed as "a, b, c"), or the first
 * problem. The cloud merges it into the model's option set; machines already built keep theirs.
 */
export function optionChange(model, form) {
  const name = String(form.name || '').trim()
  if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(name)) return { error: 'Option name: letters, digits and _ only' }
  const values = [...new Set(String(form.values || '').split(',').map((v) => v.trim()).filter(Boolean))]
  if (values.length === 0) return { error: 'An option needs at least one value' }
  const def = String(form.default || '').trim() || values[0]
  if (!values.includes(def)) return { error: `The default must be one of: ${values.join(', ')}` }
  const current = model.options?.[name]
  if (current && current.default === def && current.values.join('|') === values.join('|')) return { error: 'Nothing changed' }
  return { body: { options: { [name]: { values, default: def } } } }
}

/** G-220 / SVC-011: what an alert rule edit sends (only what changed), or the first problem. */
export function alertRuleChange(rule, form) {
  const body = {}
  const name = String(form.name || '').trim()
  if (!name) return { error: 'A rule needs a name' }
  if (name !== rule.name) body.name = name
  const threshold = form.threshold === '' || form.threshold == null ? null : Number(form.threshold)
  if (threshold !== null && !Number.isFinite(threshold)) return { error: 'Threshold must be a number' }
  if (threshold !== (rule.threshold ?? null)) body.threshold = threshold
  if (form.severity !== rule.severity) body.severity = form.severity
  if (Boolean(form.enabled) !== (rule.enabled !== false)) body.enabled = Boolean(form.enabled)
  if (!Object.keys(body).length) return { error: 'Nothing changed' }
  return { body }
}

/** G-220: the states an inventory line can be put in from the workbench. */
export const INVENTORY_STATUSES = ['installed', 'faulty', 'removed', 'replaced']

/** G-220: what an inventory line edit sends (only what changed), or the first problem. */
export function inventoryLineChange(item, form) {
  const body = {}
  for (const key of ['serialNumber', 'configValue']) {
    const value = String(form[key] ?? '').trim()
    if (value !== String(item[key] ?? '')) body[key] = value || null
  }
  if (form.status && form.status !== item.status) {
    if (!INVENTORY_STATUSES.includes(form.status)) return { error: `Status must be one of: ${INVENTORY_STATUSES.join(', ')}` }
    body.status = form.status
  }
  if (!Object.keys(body).length) return { error: 'Nothing changed' }
  return { body }
}
