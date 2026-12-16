import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, Loader2 } from 'lucide-react'
import { AuthShell } from '../components/AuthShell'
import { api, firstError } from '../lib/api'

/**
 * Cambio de contraseña mediante un enlace.
 *
 * La ruta es pública: quien llega aquí viene del email y puede que no tenga
 * sesión iniciada. Primero se comprueba que el enlace sigue siendo válido y
 * después se pide la nueva contraseña.
 */
export function ResetPasswordPage() {
  const { token = '' } = useParams()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const infoQuery = useQuery({
    queryKey: ['password-reset', token],
    queryFn: () => api.passwordResetInfo(token),
    enabled: Boolean(token),
    retry: false,
  })

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (password !== confirmation) {
      setError('La confirmación de contraseña no coincide.')

      return
    }

    setPending(true)
    setError(null)

    try {
      const result = await api.confirmPasswordReset(token, password, confirmation)

      setDone(result?.message ?? 'La contraseña se ha cambiado.')
    } catch (caught) {
      setError(firstError(caught))
    } finally {
      setPending(false)
    }
  }

  if (done) {
    return (
      <AuthShell
        title="Contraseña cambiada"
        subtitle="Ya puedes entrar con la contraseña nueva."
        footer={
          <Link to="/login" className="text-accent-soft font-semibold hover:underline">
            Ir al inicio de sesión
          </Link>
        }
      >
        <div
          role="status"
          className="border-accent/40 bg-accent/10 text-ink-100 rounded-xl border px-4 py-3 text-sm"
        >
          {done}
        </div>
      </AuthShell>
    )
  }

  if (infoQuery.isLoading) {
    return (
      <AuthShell
        title="Cambiar contraseña"
        subtitle="Comprobando el enlace…"
        footer={
          <Link to="/login" className="text-accent-soft font-semibold hover:underline">
            Volver al inicio de sesión
          </Link>
        }
      >
        <p className="text-ink-400 flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Comprobando el enlace…
        </p>
      </AuthShell>
    )
  }

  if (infoQuery.isError) {
    return (
      <AuthShell
        title="Cambiar contraseña"
        subtitle="No se ha podido comprobar el enlace."
        footer={
          <Link to="/login" className="text-accent-soft font-semibold hover:underline">
            Volver al inicio de sesión
          </Link>
        }
      >
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-100"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {firstError(infoQuery.error)}
        </div>

        <button
          type="button"
          onClick={() => void infoQuery.refetch()}
          className="btn-outline mt-4 w-full py-2.5"
        >
          Reintentar
        </button>

        <p className="text-ink-300 mt-6 text-sm">
          <Link to="/login" className="text-accent-soft font-semibold hover:underline">
            Volver al inicio de sesión
          </Link>
        </p>
      </AuthShell>
    )
  }

  if (!infoQuery.data?.valid) {
    return (
      <AuthShell
        title="Cambiar contraseña"
        subtitle="El enlace no es válido o ha caducado."
        footer={
          <Link to="/login" className="text-accent-soft font-semibold hover:underline">
            Ir al inicio de sesión
          </Link>
        }
      >
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Pide un enlace nuevo para poder cambiar la contraseña.
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Elige una nueva contraseña"
      subtitle={
        infoQuery.data.email
          ? `Este enlace es para la cuenta ${infoQuery.data.email}.`
          : 'Este enlace es para tu cuenta.'
      }
      footer={
        <Link to="/login" className="text-accent-soft font-semibold hover:underline">
          Volver al inicio de sesión
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
          <label htmlFor="new-password" className="label">
            Nueva contraseña
          </label>
          <input
            id="new-password"
            name="password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="field"
            minLength={8}
            autoComplete="new-password"
            required
          />
          <p className="text-ink-400 mt-1 text-xs">
            Al menos 8 caracteres, con al menos una letra y un número.
          </p>
        </div>

        <div>
          <label htmlFor="new-password-confirmation" className="label">
            Repite la nueva contraseña
          </label>
          <input
            id="new-password-confirmation"
            name="password_confirmation"
            type="password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            className="field"
            minLength={8}
            autoComplete="new-password"
            required
          />
        </div>

        <button type="submit" disabled={pending} className="btn-primary w-full py-2.5">
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {pending ? 'Guardando…' : 'Guardar contraseña'}
        </button>
      </form>
    </AuthShell>
  )
}
