import { useEffect } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { queueAppUpdate } from '../lib/app-update'
import { useToast } from '../context/ToastContext'

/**
 * Registro del service worker y gestión de sus actualizaciones.
 *
 * Se registra a mano (en vez de dejar que el plugin lo haga) por una razón
 * concreta: en modo automático, cada despliegue recargaba la página en
 * cuanto se activaba el service worker nuevo, y con el móvil bloqueado esa
 * recarga cortaba la música de golpe.
 *
 * Aquí la actualización se encola: el reproductor bloquea la aplicación
 * mientras suena música (`lib/app-update.ts`) y la actualización se aplica
 * en cuanto el usuario para la canción.
 */

/**
 * El registro solo puede hacerse una vez.
 *
 * En desarrollo, React monta los componentes dos veces (StrictMode): sin este
 * aviso, el service worker se registraba dos veces y el aviso de "versión
 * nueva" salía duplicado.
 */
let registered = false

export function ServiceWorkerUpdater() {
  const toast = useToast()

  useEffect(() => {
    if (registered) {
      return
    }

    registered = true

    const updateSW = registerSW({
      // Se registra en el momento: la PWA debe poder escuchar sin conexión
      // desde la primera visita.
      immediate: true,
      onNeedRefresh() {
        queueAppUpdate(() => updateSW(true))

        toast.info(
          'Hay una versión nueva disponible. Se instalará cuando no estés escuchando.',
        )
      },
      onOfflineReady() {
        toast.info('Sonora ya está lista para funcionar sin conexión.')
      },
      onRegisterError(error) {
        // Sin service worker la aplicación sigue funcionando: solo se pierde
        // el modo sin conexión.
        console.warn('No se pudo registrar el service worker:', error)
      },
    })
  }, [toast])

  return null
}
