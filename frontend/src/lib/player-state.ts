/**
 * Estado del reproductor entre sesiones.
 *
 * En el móvil, el sistema puede suspender la PWA cuando la pantalla se
 * bloquea (o cerrar la pestaña por falta de memoria). Sin este estado, al
 * volver a abrir la aplicación la música empieza de cero y parece
 * que "se ha cerrado de golpe". Guardando la canción y la posición, al
 * volver se retoma exactamente donde estaba.
 *
 * También se guardan los modos de reproducción (repetir y aleatorio): el
 * usuario los elige a propósito y no tiene que reconfigurarlos cada vez.
 */

export type RepeatMode = 'off' | 'all' | 'one'

/** Clave del estado completo del reproductor. */
const STATE_KEY = 'sonora:player-state'

/** Clave del modo de repetición. */
const REPEAT_KEY = 'sonora:repeat'

/** Clave del modo aleatorio. */
const SHUFFLE_KEY = 'sonora:shuffle'

/** Modo de repetición por defecto: repetir la cola de forma continua. */
export const DEFAULT_REPEAT_MODE: RepeatMode = 'all'

export interface PlayerState {
  /** Canción que estaba sonando. */
  songId: number
  /** Posición dentro de la canción, en segundos. */
  position: number
  /** Modo de repetición. */
  repeat: RepeatMode
  /** Modo aleatorio. */
  shuffle: boolean
  /** Momento en que se guardó (epoch en milisegundos). */
  savedAt: number
}

/**
 * Los navegadores en modo privado lanzan al escribir en `localStorage`.
 * El reproductor no puede romperse por eso: se guarda lo que se pueda.
 */
function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Sin almacenamiento: el reproductor sigue funcionando, solo que sin
    // estado entre sesiones.
  }
}

function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Nada que hacer.
  }
}

/** Modo de repetición actual. Por defecto, la cola se repite en bucle. */
export function readRepeatMode(): RepeatMode {
  const stored = safeGet(REPEAT_KEY)

  return stored === 'off' || stored === 'one' || stored === 'all' ? stored : DEFAULT_REPEAT_MODE
}

export function writeRepeatMode(mode: RepeatMode): void {
  safeSet(REPEAT_KEY, mode)
}

/** Modo aleatorio actual. Por defecto, desactivado. */
export function readShuffle(): boolean {
  return safeGet(SHUFFLE_KEY) === '1'
}

export function writeShuffle(enabled: boolean): void {
  safeSet(SHUFFLE_KEY, enabled ? '1' : '0')
}

/** Guarda la posición y la canción en curso. */
export function writePlayerState(state: Omit<PlayerState, 'savedAt'>): void {
  safeSet(
    STATE_KEY,
    JSON.stringify({ ...state, savedAt: Date.now() } satisfies PlayerState),
  )
}

/**
 * Estado guardado en la última sesión, si sigue siendo utilizable.
 *
 * Se descarta si es muy antiguo: volver a una canción de hace semanas no
 * tiene sentido y ocupa espacio sin ningún propósito.
 */
export function readPlayerState(maxAgeMs = 1000 * 60 * 60 * 24 * 7): PlayerState | null {
  const raw = safeGet(STATE_KEY)

  if (!raw) {
    return null
  }

  try {
    const parsed = JSON.parse(raw) as Partial<PlayerState>

    if (
      typeof parsed.songId !== 'number' ||
      !Number.isFinite(parsed.songId) ||
      parsed.songId <= 0 ||
      typeof parsed.position !== 'number' ||
      !Number.isFinite(parsed.position) ||
      typeof parsed.savedAt !== 'number'
    ) {
      return null
    }

    if (Date.now() - parsed.savedAt > maxAgeMs) {
      return null
    }

    return {
      songId: parsed.songId,
      position: Math.max(0, parsed.position),
      repeat: parsed.repeat === 'off' || parsed.repeat === 'one' ? parsed.repeat : DEFAULT_REPEAT_MODE,
      shuffle: parsed.shuffle === true,
      savedAt: parsed.savedAt,
    }
  } catch {
    return null
  }
}

/** Olvida el estado guardado (al vaciar la cola o cerrar sesión). */
export function clearPlayerState(): void {
  safeRemove(STATE_KEY)
}
