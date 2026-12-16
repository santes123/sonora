import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { AlertCircle, Camera, Loader2, Save } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, firstError } from '../lib/api'
import { formatDate } from '../lib/format'

/** Tamaño máximo del avatar: 5 MB. */
const AVATAR_MAX_BYTES = 5 * 1024 * 1024

/** Formatos de imagen que acepta el servidor. */
const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp']

/**
 * Libera la URL temporal de la vista previa, si la hay.
 *
 * En los navegadores esto es siempre posible; el `typeof` solo protege a los
 * entornos de prueba, donde la API de objetos puede no existir.
 */
function releasePreview(preview: string | null): void {
  if (preview && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(preview)
  }
}

/**
 * Perfil del usuario.
 *
 * Dos bloques: los datos de la cuenta (nombre, correo y fecha de alta) y la
 * imagen de perfil. Al guardar se actualiza el usuario del contexto para que
 * la cabecera y el resto de la aplicación muestren los datos nuevos.
 */
export function ProfilePage() {
  const { user, updateUser } = useAuth()
  const toast = useToast()

  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const previewRef = useRef<string | null>(null)

  // La vista previa se crea con una URL temporal: hay que liberarla cuando
  // se cambia el fichero o se sale de la página.
  useEffect(() => {
    return () => {
      releasePreview(previewRef.current)
      previewRef.current = null
    }
  }, [])

  if (!user) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-white">Perfil</h1>
        <p className="text-ink-300 text-sm">No hay ninguna sesión activa.</p>
      </div>
    )
  }

  const emailChanged = email.trim() !== user.email

  const handleAvatarChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null

    setAvatarError(null)

    if (!file) {
      setAvatarFile(null)
      setAvatarPreview(null)

      return
    }

    if (!AVATAR_TYPES.includes(file.type)) {
      setAvatarError('La imagen debe estar en formato PNG, JPEG o WebP.')
      setAvatarFile(null)
      setAvatarPreview(null)
      event.target.value = ''

      return
    }

    if (file.size > AVATAR_MAX_BYTES) {
      setAvatarError('La imagen no puede pesar más de 5 MB.')
      setAvatarFile(null)
      setAvatarPreview(null)
      event.target.value = ''

      return
    }

    if (previewRef.current) {
      releasePreview(previewRef.current)
    }

    const preview =
      typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null

    previewRef.current = preview
    setAvatarFile(file)
    setAvatarPreview(preview)
  }

  const handleUploadAvatar = async () => {
    if (!avatarFile) {
      return
    }

    setUploading(true)
    setAvatarError(null)

    try {
      const updated = await api.uploadAvatar(avatarFile)

      updateUser({ ...user, ...updated })
      setAvatarFile(null)
      setAvatarPreview(null)
      releasePreview(previewRef.current)
      previewRef.current = null
      toast.success('Avatar actualizado.')
    } catch (caught) {
      setAvatarError(firstError(caught))
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!name.trim()) {
      setError('El nombre es obligatorio.')

      return
    }

    if (emailChanged && !currentPassword) {
      setError('Para cambiar el correo necesitas confirmar tu contraseña actual.')

      return
    }

    setSaving(true)
    setError(null)

    try {
      const payload: { name: string; email: string; current_password?: string } = {
        name: name.trim(),
        email: email.trim(),
      }

      // La contraseña actual solo se manda cuando cambia el correo: es lo que
      // el backend pide para poder cambiar el email de una cuenta.
      if (emailChanged) {
        payload.current_password = currentPassword
      }

      const updated = await api.updateProfile(payload)

      updateUser({ ...user, ...updated })
      setCurrentPassword('')
      toast.success('Perfil actualizado.')
    } catch (caught) {
      setError(firstError(caught))
    } finally {
      setSaving(false)
    }
  }

  const initial = user.name.slice(0, 1).toUpperCase()

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white">Perfil</h1>
        <p className="text-ink-300 mt-1 text-sm">
          Tus datos de cuenta y tu imagen de perfil.
        </p>
      </header>

      <section
        aria-labelledby="cuenta-heading"
        className="border-ink-700/70 bg-ink-900/40 rounded-2xl border p-6"
      >
        <h2 id="cuenta-heading" className="text-lg font-semibold text-white">
          Tu cuenta
        </h2>

        <div className="mt-4 flex items-center gap-4">
          {user.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={`Avatar de ${user.name}`}
              className="size-16 rounded-full object-cover"
            />
          ) : (
            <span
              className="from-accent to-hot flex size-16 items-center justify-center rounded-full bg-gradient-to-br text-xl font-bold text-white uppercase"
              aria-hidden="true"
            >
              {initial}
            </span>
          )}

          <dl className="min-w-0 space-y-1">
            <div>
              <dt className="text-ink-400 text-xs">Nombre</dt>
              <dd className="truncate text-sm text-white">{user.name}</dd>
            </div>
            <div>
              <dt className="text-ink-400 text-xs">Correo</dt>
              <dd className="truncate text-sm text-white">{user.email}</dd>
            </div>
            <div>
              <dt className="text-ink-400 text-xs">Rol</dt>
              <dd className="text-sm text-white">
                {user.role === 'admin' ? 'Administrador' : 'Usuario'}
              </dd>
            </div>
            {user.created_at ? (
              <div>
                <dt className="text-ink-400 text-xs">Fecha de alta</dt>
                <dd className="text-sm text-white">{formatDate(user.created_at)}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      </section>

      <section
        aria-labelledby="avatar-heading"
        className="border-ink-700/70 bg-ink-900/40 rounded-2xl border p-6"
      >
        <h2
          id="avatar-heading"
          className="flex items-center gap-2 text-lg font-semibold text-white"
        >
          <Camera className="size-5 text-accent-soft" aria-hidden="true" />
          Imagen de perfil
        </h2>

        <p className="text-ink-400 mt-2 text-sm">
          PNG, JPEG o WebP de hasta 5 MB. Se muestra junto a tu nombre en la
          cabecera.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <div className="size-20 shrink-0 overflow-hidden rounded-full bg-ink-800">
            {avatarPreview ? (
              <img
                src={avatarPreview}
                alt="Vista previa del avatar"
                className="size-full object-cover"
              />
            ) : user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={`Avatar de ${user.name}`}
                className="size-full object-cover"
              />
            ) : (
              <span
                className="from-accent to-hot flex size-full items-center justify-center bg-gradient-to-br text-xl font-bold text-white uppercase"
                aria-hidden="true"
              >
                {initial}
              </span>
            )}
          </div>

          <div className="flex-1">
            <label htmlFor="avatar" className="label">
              Archivo de imagen
            </label>
            <input
              id="avatar"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarChange}
              className="text-ink-300 block w-full text-sm file:border-ink-600 file:bg-ink-800 file:mr-3 file:rounded-full file:border file:px-4 file:py-2 file:text-xs file:font-semibold file:text-ink-100"
            />
          </div>
        </div>

        {avatarError ? (
          <p role="alert" className="mt-3 text-sm text-red-300">
            {avatarError}
          </p>
        ) : null}

        <button
          type="button"
          onClick={handleUploadAvatar}
          disabled={!avatarFile || uploading}
          className="btn-outline mt-4"
        >
          {uploading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Camera className="size-4" aria-hidden="true" />
          )}
          Guardar avatar
        </button>
      </section>

      <section
        aria-labelledby="datos-heading"
        className="border-ink-700/70 bg-ink-900/40 rounded-2xl border p-6"
      >
        <h2 id="datos-heading" className="text-lg font-semibold text-white">
          Editar datos
        </h2>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-100"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {error}
            </div>
          ) : null}

          <div>
            <label htmlFor="profile-name" className="label">
              Nombre
            </label>
            <input
              id="profile-name"
              name="name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="field"
              maxLength={120}
              autoComplete="name"
              required
            />
          </div>

          <div>
            <label htmlFor="profile-email" className="label">
              Correo electrónico
            </label>
            <input
              id="profile-email"
              name="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field"
              autoComplete="email"
              required
            />
          </div>

          {/* La contraseña actual solo se pide cuando se cambia el correo:
              es la confirmación de que la cuenta es tuya. */}
          {emailChanged ? (
            <div>
              <label htmlFor="profile-current-password" className="label">
                Contraseña actual
              </label>
              <input
                id="profile-current-password"
                name="current_password"
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                className="field"
                autoComplete="current-password"
              />
              <p className="text-ink-400 mt-1 text-xs">
                Necesaria para cambiar el correo electrónico.
              </p>
            </div>
          ) : null}

          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="size-4" aria-hidden="true" />
            )}
            Guardar cambios
          </button>
        </form>
      </section>
    </div>
  )
}
