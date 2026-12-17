/** Copy for software Safety Stop / Stop All Machines confirm dialogs (FR-SW-UI-007). */

export function safetyStopConfirmCopy({ scope = 'machine', targetLabel = '' } = {}) {
  if (scope === 'all') {
    return {
      title: 'Stop all machines?',
      body: 'This sends a Safety Stop to every machine in view. Belts latch SAFETY STOP and need an authorized Start before they can move again. Confirm only if the floor is clear and you intend to halt the fleet.',
      confirmLabel: 'Stop All Machines',
    }
  }
  const name = targetLabel ? ` ${targetLabel}` : ''
  return {
    title: `Safety Stop${name}?`,
    body: 'This latches SAFETY STOP on the machine. The belt stops and will not move again until an authorized Start clears the latch. Confirm only if you intend to halt that machine now.',
    confirmLabel: 'Safety Stop',
  }
}
