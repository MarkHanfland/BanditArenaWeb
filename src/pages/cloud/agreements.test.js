import assert from 'node:assert/strict'
import test from 'node:test'
import {
  agreementActions,
  agreementStatus,
  draftAgreementBody,
  exceptionLabel,
  invoiceMoneyBody,
  invoiceStatus,
  openExceptions,
  previousPeriod,
} from './agreements.js'

const actionsOf = (agreement) => agreementActions(agreement).map((entry) => entry.action)

test('G-233: only the status changes the cloud allows are offered', () => {
  assert.deepEqual(actionsOf({ status: 'draft', agreementType: 'lease' }), ['end'])
  assert.deepEqual(actionsOf({ status: 'active', agreementType: 'purchase' }), ['mark_past_due', 'end'])
  assert.deepEqual(actionsOf({ status: 'active', agreementType: 'lease' }), ['mark_past_due', 'buy_out', 'return', 'end'])
  assert.ok(actionsOf({ status: 'active', agreementType: 'pilot_loan' }).includes('close_term'))
  assert.deepEqual(actionsOf({ status: 'suspended', agreementType: 'placement' }), ['record_payment', 'end'])
  assert.deepEqual(actionsOf({ status: 'ended', agreementType: 'lease' }), [])
  assert.equal(agreementActions(null).length, 0)
  assert.equal(agreementStatus('past_due').label, 'Past due')
  assert.equal(agreementStatus('mystery').label, 'mystery')
})

test('G-233: a draft needs a type, plan and start, and an end unless it is a purchase', () => {
  assert.equal(draftAgreementBody({}).error, 'Choose an agreement type')
  assert.equal(draftAgreementBody({ agreementType: 'lease', planId: 'p', termStart: '2027-01-01' }).error,
    'This agreement type needs an end date')
  assert.equal(draftAgreementBody({ agreementType: 'lease', planId: 'p', termStart: '2027-01-01', termEnd: '2026-01-01' }).error,
    'The end date is before the start date')
  const { body } = draftAgreementBody({
    agreementType: 'purchase',
    planId: ' venue_pro ',
    termStart: '2027-01-01',
    deviceIds: 'instance-1, instance-2 instance-1',
    paidInFull: true,
  })
  assert.deepEqual(body, {
    agreementType: 'purchase',
    planId: 'venue_pro',
    termStart: '2027-01-01',
    deviceIds: ['instance-1', 'instance-2'],
    paidInFull: true,
  })
})

test('G-233: a statement lists the exceptions still open, and the usual period is last month', () => {
  const statement = {
    exceptions: [
      { exceptionId: 'unpriced:s1', kind: 'unpriced' },
      { exceptionId: 'comp:s2', kind: 'comp_allowance' },
    ],
    acceptedExceptionIds: ['comp:s2'],
  }
  assert.deepEqual(openExceptions(statement).map((exception) => exception.exceptionId), ['unpriced:s1'])
  assert.equal(exceptionLabel({ kind: 'comp_allowance' }), 'Free session beyond the comp allowance')
  assert.equal(previousPeriod(new Date('2027-01-15T12:00:00Z')), '2026-12')
  assert.equal(previousPeriod(new Date('2027-03-01T00:00:00Z')), '2027-02')
})

test('G-230: an unpaid invoice past its due date reads overdue', () => {
  const now = new Date('2026-12-20T00:00:00Z')
  assert.equal(invoiceStatus({ status: 'issued', dueAt: '2026-12-19T00:00:00Z' }, now).label, 'Overdue')
  assert.equal(invoiceStatus({ status: 'issued', dueAt: '2026-12-21T00:00:00Z' }, now).label, 'Issued')
  assert.equal(invoiceStatus({ status: 'paid', dueAt: '2026-12-01T00:00:00Z' }, now).label, 'Paid')
  assert.equal(invoiceStatus({ status: 'partially_paid', dueAt: '2026-12-01T00:00:00Z' }, now).label, 'Overdue')
})

test('G-230: payment and credit note bodies', () => {
  assert.deepEqual(invoiceMoneyBody('payment', { amountUsd: '120.456', transactionId: ' ach-1 ' }).body, { amountUsd: 120.46, transactionId: 'ach-1' })
  assert.equal(invoiceMoneyBody('payment', { amountUsd: '10', transactionId: '' }).error, 'Enter the payment reference')
  assert.equal(invoiceMoneyBody('payment', { amountUsd: '0', transactionId: 'x' }).error, 'Enter an amount more than 0')
  assert.equal(invoiceMoneyBody('payment', { amountUsd: '5', transactionId: 'x', paidAt: '2026-12-02' }).body.paidAt, '2026-12-02T12:00:00.000Z')
  assert.deepEqual(invoiceMoneyBody('credit', { amountUsd: '25', reason: 'Downtime' }).body, { amountUsd: 25, reason: 'Downtime' })
  assert.equal(invoiceMoneyBody('credit', { amountUsd: '25', reason: '' }).error, 'A credit note needs a reason')
})
