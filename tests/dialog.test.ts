import { describe, expect, it } from 'vitest'
import { confirmDialog, confirmState, settleConfirm } from '../src/renderer/dialog'

describe('confirmation dialog', () => {
  it('opens with the requested copy and resolves the user choice', async () => {
    const choice = confirmDialog({ title: 'Quit?', message: 'Connections will close.', confirmText: 'Quit', danger: true })
    expect(confirmState).toMatchObject({ open: true, title: 'Quit?', danger: true })
    settleConfirm(true)
    await expect(choice).resolves.toBe(true)
    expect(confirmState.open).toBe(false)
  })

  it('does not use one confirmation to authorize a different action', async () => {
    const close = confirmDialog({ title: 'Close', message: 'Close the window?', confirmText: 'Close' })
    const remove = confirmDialog({ title: 'Delete', message: 'Delete this folder?', confirmText: 'Delete', danger: true })
    try {
      expect(confirmState.title).toBe('Close')
      settleConfirm(true)
      await expect(close).resolves.toBe(true)
      await expect(remove).resolves.toBe(false)
    } finally {
      settleConfirm(false)
    }
  })
})
