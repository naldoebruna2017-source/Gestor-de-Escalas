import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ConfirmDialog } from '@/components/common/ConfirmDialog'

function setup(onConfirm: () => Promise<void>) {
  const onOpenChange = vi.fn()
  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title="Arquivar?"
      description="Descrição"
      confirmLabel="Arquivar"
      destructive
      onConfirm={onConfirm}
    />,
  )
  return onOpenChange
}

describe('ConfirmDialog', () => {
  it('fecha após a ação ser concluída', async () => {
    const onOpenChange = setup(vi.fn().mockResolvedValue(undefined))
    await userEvent.click(screen.getByRole('button', { name: 'Arquivar' }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('permanece aberto se a ação falhar', async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error('falhou'))
    const onOpenChange = setup(onConfirm)
    await userEvent.click(screen.getByRole('button', { name: 'Arquivar' }))
    await waitFor(() => expect(onConfirm).toHaveBeenCalled())
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
    expect(screen.getByRole('button', { name: 'Arquivar' })).toBeEnabled()
  })
})
