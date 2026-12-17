/**
 * FR-SW-UI-022 New customer: the customer, the operator account that holds its staff and records, its first
 * venue, then the Account Owner's invitation. Each step needs the one before it. `done` holds what already
 * exists, so trying again after a failure goes on from the step that failed and creates nothing twice.
 */
export async function setUpCustomer(form, api, previous = {}) {
  const done = { ...previous }
  const run = async (step, call, pick) => {
    if (done[step]) return null
    const result = await call()
    if (result.error) return { done, failed: step, error: result.error }
    done[step] = pick(result.data) || true
    return null
  }
  const name = form.customerName.trim()
  const stopped = await run('customer', () => api.createCustomer({
    name,
    ...(form.billingEmail.trim() ? { billingEmail: form.billingEmail.trim() } : {}),
  }), (data) => data?.customer)
    || await run('account', () => api.createOperator({
      name, customerId: done.customer.customerId, timezone: form.timezone,
    }), (data) => data?.operator)
  if (stopped) return stopped

  const inAccount = { tenant: done.account.operatorId }
  const halted = await run('venue', () => api.createVenue({
    name: form.venueName.trim(),
    ownerCustomerId: done.customer.customerId,
    timezone: form.timezone,
    policyProfile: form.policyProfile,
    ...(form.address.trim() ? { formattedAddress: form.address.trim() } : {}),
  }, inAccount), (data) => data?.venue)
  if (halted) return halted

  const email = form.ownerEmail.trim().toLowerCase()
  if (email) {
    const unsent = await run('invitation', () => api.createStaffInvitation({
      email, role: 'account-owner', scopeType: 'tenant', scopeId: done.account.operatorId,
    }, inAccount), (data) => ({ email, mailed: ['sent', 'queued'].includes(data?.email?.status) }))
    if (unsent) return unsent
  }
  return { done, failed: null, error: '' }
}
