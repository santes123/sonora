import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProfilePage } from './ProfilePage'

const updateProfile = vi.fn()
const uploadAvatar = vi.fn()

vi.mock('../lib/api', () => ({
  api: {
    updateProfile: (payload: unknown) => updateProfile(payload),
    uploadAvatar: (file: File) => uploadAvatar(file),
  },
  firstError: (error: unknown) => (error instanceof Error ? error.message : 'Error'),
}))

const toastSuccess = vi.fn()
const toastError = vi.fn()

vi.mock('../context/ToastContext', () => ({
  useToast: () => ({ success: toastSuccess, error: toastError, info: vi.fn() }),
}))

const updateUser = vi.fn()

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 3,
      name: 'Ana Torres',
      email: 'ana@sonora.local',
      role: 'user',
      avatar_url: null,
      created_at: '2024-05-02T10:00:00Z',
    },
    updateUser: (user: unknown) => updateUser(user),
  }),
}))

function renderPage() {
  return render(
    <MemoryRouter>
      <ProfilePage />
    </MemoryRouter>,
  )
}

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    updateProfile.mockResolvedValue({
      id: 3,
      name: 'Ana Torres',
      email: 'ana@sonora.local',
      role: 'user',
      avatar_url: null,
      created_at: '2024-05-02T10:00:00Z',
    })
    uploadAvatar.mockResolvedValue({
      id: 3,
      name: 'Ana Torres',
      email: 'ana@sonora.local',
      role: 'user',
      avatar_url: '/avatares/3.webp',
      created_at: '2024-05-02T10:00:00Z',
    })
  })

  it('muestra los datos de la cuenta', () => {
    renderPage()

    expect(screen.getByText('Ana Torres')).toBeInTheDocument()
    expect(screen.getByText('ana@sonora.local')).toBeInTheDocument()
    expect(screen.getByText('Usuario')).toBeInTheDocument()
  })

  it('guarda el nombre y el correo', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.clear(screen.getByLabelText('Nombre'))
    await user.type(screen.getByLabelText('Nombre'), 'Ana Torres Ruiz')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    await waitFor(() =>
      expect(updateProfile).toHaveBeenCalledWith({
        name: 'Ana Torres Ruiz',
        email: 'ana@sonora.local',
      }),
    )
    expect(updateUser).toHaveBeenCalled()
    expect(toastSuccess).toHaveBeenCalledWith('Perfil actualizado.')
  })

  it('pide la contraseña actual cuando se cambia el correo', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.clear(screen.getByLabelText('Correo electrónico'))
    await user.type(screen.getByLabelText('Correo electrónico'), 'nuevo@sonora.local')

    await user.type(await screen.findByLabelText('Contraseña actual'), 'secreto123')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    await waitFor(() =>
      expect(updateProfile).toHaveBeenCalledWith({
        name: 'Ana Torres',
        email: 'nuevo@sonora.local',
        current_password: 'secreto123',
      }),
    )
  })

  it('sube el avatar elegido', async () => {
    const user = userEvent.setup()
    const file = new File(['imagen'], 'avatar.png', { type: 'image/png' })

    renderPage()

    await user.upload(screen.getByLabelText('Archivo de imagen'), file)
    await user.click(screen.getByRole('button', { name: 'Guardar avatar' }))

    await waitFor(() => expect(uploadAvatar).toHaveBeenCalledWith(file))
    expect(updateUser).toHaveBeenCalled()
  })

  it('avisa cuando la imagen pesa más de 5 MB', async () => {
    const user = userEvent.setup()
    const file = new File(['imagen'], 'avatar.png', { type: 'image/png' })

    Object.defineProperty(file, 'size', { value: 6 * 1024 * 1024 })

    renderPage()

    await user.upload(screen.getByLabelText('Archivo de imagen'), file)

    expect(await screen.findByText('La imagen no puede pesar más de 5 MB.')).toBeInTheDocument()
    expect(uploadAvatar).not.toHaveBeenCalled()
  })
})
