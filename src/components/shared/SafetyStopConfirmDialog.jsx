import React from 'react'
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material'
import { safetyStopConfirmCopy } from './safetyStopConfirm'

/**
 * Confirm before any software Safety Stop or Stop All Machines action.
 * Physical E-stop remains immediate and is out of scope here (FR-SW-UI-007).
 */
export default function SafetyStopConfirmDialog({
  open,
  scope = 'machine',
  targetLabel = '',
  onCancel,
  onConfirm,
  confirming = false,
}) {
  const copy = safetyStopConfirmCopy({ scope, targetLabel })
  return (
    <Dialog
      open={Boolean(open)}
      onClose={confirming ? undefined : onCancel}
      aria-labelledby="safety-stop-confirm-title"
      data-testid="safety-stop-confirm-dialog"
    >
      <DialogTitle id="safety-stop-confirm-title">{copy.title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{copy.body}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={confirming} sx={{ minHeight: 44 }} data-testid="safety-stop-confirm-cancel">
          Cancel
        </Button>
        <Button
          color="error"
          variant="contained"
          onClick={onConfirm}
          disabled={confirming}
          sx={{ minHeight: 44 }}
          data-testid="safety-stop-confirm"
        >
          {confirming ? 'Stopping…' : copy.confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
