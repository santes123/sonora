import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Loader2 } from 'lucide-react'
import { AuthShell } from '../components/AuthShell'
import { api, firstError } from '../lib/api'

/**
 * Recuperación de contraseña ("he olvidado mi contraseña").
 *
 * El formulario solo pide el correo y la respuesta es siempre la misma,
 * exista o no la cuenta: no se puede usar para averiguar qué correos están
 * dados de alta.
 */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setPending(true)
    setError(null)
    setMessage(null)

    try {
      const result = await api.requestPasswordReset(email.trim())

      setMessage(result?.message ?? 'Si la cuenta existe, te hemos enviado un email con el enlace.')
    } catch (caught) {
      setError(firstError(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthShell
      title="He olvidado mi contraseña"
      subtitle="Escribe tu correo y te enviaremos un enlace para crear una contraseña nueva."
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

        {message ? (
          <div
            role="status"
            className="border-accent/40 bg-accent/10 text-ink-100 rounded-xl border px-4 py-3 text-sm"
          >
            {message}
          </div>
        ) : null}

        <div>
          <label htmlFor="email" className="label">
            Correo electrónico
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="field"
            placeholder="tu@correo.com"
          />
        </div>

        <button type="submit" disabled={pending} className="btn-primary w-full py-2.5">
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {pending ? 'Enviando…' : 'Enviar enlace'}
        </button>
      </form>
    </AuthShell>
  )
}
