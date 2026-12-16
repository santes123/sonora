import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  hasPendingAppUpdate,
  queueAppUpdate,
  resetAppUpdate,
  setUpdateBlocked,
} from './app-update'

describe('actualización de la aplicación', () => {
  beforeEach(() => {
    resetAppUpdate()
  })

  it('aplica la actualización en cola cuando no hay nada sonando', () => {
    const apply = vi.fn()

    queueAppUpdate(apply)

    expect(apply).toHaveBeenCalledTimes(1)
    expect(hasPendingAppUpdate()).toBe(false)
  })

  it('espera a que pare la música', () => {
    const apply = vi.fn()

    setUpdateBlocked(true)
    queueAppUpdate(apply)

    expect(apply).not.toHaveBeenCalled()
    expect(hasPendingAppUpdate()).toBe(true)

    // Al pausar la música, la actualización se aplica.
    setUpdateBlocked(false)

    expect(apply).toHaveBeenCalledTimes(1)
    expect(hasPendingAppUpdate()).toBe(false)
  })

  it('aplica la actualización pendiente al desbloquear', () => {
    const apply = vi.fn()

    setUpdateBlocked(true)
    queueAppUpdate(apply)
    setUpdateBlocked(true)
    setUpdateBlocked(false)

    expect(apply).toHaveBeenCalledTimes(1)
  })
})
