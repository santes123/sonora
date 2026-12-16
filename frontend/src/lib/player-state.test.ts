import { beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_REPEAT_MODE,
  clearPlayerState,
  readPlayerState,
  readRepeatMode,
  readShuffle,
  writePlayerState,
  writeRepeatMode,
  writeShuffle,
} from './player-state'

describe('estado del reproductor', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('repite la cola por defecto', () => {
    expect(DEFAULT_REPEAT_MODE).toBe('all')
    expect(readRepeatMode()).toBe('all')
  })

  it('guarda y recupera el modo de repetición', () => {
    writeRepeatMode('one')
    expect(readRepeatMode()).toBe('one')

    writeRepeatMode('off')
    expect(readRepeatMode()).toBe('off')

    writeRepeatMode('all')
    expect(readRepeatMode()).toBe('all')
  })

  it('ignora un modo de repetición guardado que no existe', () => {
    window.localStorage.setItem('sonora:repeat', 'inventado')

    expect(readRepeatMode()).toBe('all')
  })

  it('el modo aleatorio está desactivado por defecto', () => {
    expect(readShuffle()).toBe(false)

    writeShuffle(true)
    expect(readShuffle()).toBe(true)

    writeShuffle(false)
    expect(readShuffle()).toBe(false)
  })

  it('guarda la canción y la posición en curso', () => {
    writePlayerState({ songId: 7, position: 42.5, repeat: 'all', shuffle: true })

    const saved = readPlayerState()

    expect(saved).not.toBeNull()
    expect(saved?.songId).toBe(7)
    expect(saved?.position).toBeCloseTo(42.5)
    expect(saved?.repeat).toBe('all')
    expect(saved?.shuffle).toBe(true)
  })

  it('descarta un estado guardado demasiado antiguo', () => {
    writePlayerState({ songId: 7, position: 10, repeat: 'all', shuffle: false })

    // Envejece el estado más de una semana.
    const raw = window.localStorage.getItem('sonora:player-state')
    const parsed = JSON.parse(raw as string) as { savedAt: number }
    parsed.savedAt = Date.now() - 1000 * 60 * 60 * 24 * 8
    window.localStorage.setItem('sonora:player-state', JSON.stringify(parsed))

    expect(readPlayerState()).toBeNull()
  })

  it('descarta un estado corrupto', () => {
    window.localStorage.setItem('sonora:player-state', 'no es json')

    expect(readPlayerState()).toBeNull()
  })

  it('olvida el estado guardado', () => {
    writePlayerState({ songId: 7, position: 10, repeat: 'all', shuffle: false })
    clearPlayerState()

    expect(readPlayerState()).toBeNull()
  })
})
