/**
 * Coordinación de la actualización del service worker.
 *
 * En modo `autoUpdate` (el valor por defecto de vite-plugin-pwa) cada
 * despliegue recarga la página en cuanto el service worker nuevo se activa.
 * Con el móvil bloqueado y la música sonando, esa recarga cortaba el audio
 * de golpe: la aplicación parecía "cerrarse" sola.
 *
 * Aquí la actualización se pone en cola y solo se aplica cuando no hay nada
 * sonando. Mientras tanto, el usuario puede seguir escuchando y la nueva
 * versión se instala en el momento en que para la música.
 */

/** Función que aplica la actualización (recarga la página con la versión nueva). */
let pendingUpdate: (() => void) | null = null

/** Hay algo sonando: la actualización espera. */
let blocked = false

/** Aplica la actualización pendiente si ya es seguro hacerlo. */
function flush(): void {
  if (pendingUpdate === null || blocked) {
    return
  }

  const apply = pendingUpdate
  pendingUpdate = null
  apply()
}

/**
 * Bloquea o desbloquea la actualización.
 *
 * El reproductor la llama mientras suena: con música sonando, la recarga
 * se aplaza.
 */
export function setUpdateBlocked(value: boolean): void {
  blocked = value

  if (!blocked) {
    flush()
  }
}

/** Encola una actualización pendiente. */
export function queueAppUpdate(apply: () => void): void {
  pendingUpdate = apply
  flush()
}

/** ¿Hay una actualización esperando? */
export function hasPendingAppUpdate(): boolean {
  return pendingUpdate !== null
}

/** Solo para tests: forgets el estado pendiente. */
export function resetAppUpdate(): void {
  pendingUpdate = null
  blocked = false
}
