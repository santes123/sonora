import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ResetPasswordPage } from './ResetPasswordPage'

const passwordResetInfo = vi.fn()
const confirmPasswordReset = vi.fn()

vi.mock('../lib/api', () => ({
  api: {
    passwordResetInfo: (token: string) => passwordResetInfo(token),
    confirmPasswordReset: (token: string, password: string, confirmation: string) =>
      confirmPasswordReset(token, password, confirmation),
  },
  firstError: (error: unknown) => (error instanceof Error ? error.message : 'Error'),
}))

function renderPage(token = 'token-123') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/reset-password/${token}`]}>
        <Routes>
          <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    passwordResetInfo.mockResolvedValue({
      valid: true,
      email: 'a***@sonora.local',
      expires_at: null,
    })
    confirmPasswordReset.mockResolvedValue({ message: 'Contraseña actualizada.' })
  })

  it('pide la nueva contraseña y su confirmación con un enlace válido', async () => {
    const user = userEvent.setup()

    renderPage()

    expect(await screen.findByLabelText('Nueva contraseña')).toBeInTheDocument()
    expect(screen.getByLabelText('Repite la nueva contraseña')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Nueva contraseña'), 'nueva1234')
    await user.type(screen.getByLabelText('Repite la nueva contraseña'), 'nueva1234')
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))

    await waitFor(() =>
      expect(confirmPasswordReset).toHaveBeenCalledWith('token-123', 'nueva1234', 'nueva1234'),
    )
    expect(await screen.findByText('Contraseña actualizada.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir al inicio de sesión' })).toBeInTheDocument()
  })

  it('avisa cuando el enlace no es válido', async () => {
    passwordResetInfo.mockResolvedValue({ valid: false, email: null, expires_at: null })

    renderPage()

    expect(
      await screen.findByText(/El enlace no es válido o ha caducado/),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Nueva contraseña')).toBeNull()
  })

  it('ofrece reintentar cuando no se puede comprobar el enlace', async () => {
    passwordResetInfo.mockRejectedValue(new Error('No se ha podido conectar con el servidor.'))

    renderPage()

    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })
})
