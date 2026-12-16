import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { setUpdateBlocked } from '../lib/app-update'
import {
  clearPlayerState,
  readPlayerState,
  readRepeatMode,
  readShuffle,
  writePlayerState,
  writeRepeatMode,
  writeShuffle,
  type RepeatMode,
} from '../lib/player-state'
import { useOffline } from './OfflineContext'
import { useToast } from './ToastContext'
import type { Song } from '../types'

export type { RepeatMode }

interface PlayerContextValue {
  queue: Song[]
  current: Song | null
  isPlaying: boolean
  currentTime: number
  duration: number
  volume: number
  muted: boolean
  shuffle: boolean
  repeat: RepeatMode
  playQueue: (songs: Song[], startIndex?: number) => void
  playSong: (song: Song) => void
  togglePlay: () => void
  next: () => void
  previous: () => void
  seek: (seconds: number) => void
  setVolume: (value: number) => void
  toggleMute: () => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  addToQueue: (song: Song) => void
  clearQueue: () => void
}

const PlayerContext = createContext<PlayerContextValue | null>(null)

const VOLUME_KEY = 'sonora:volume'

/**
 * Cada cuánto se despierta al service worker mientras suena música.
 *
 * Un service worker ocioso puede ser terminado por el navegador. El ping lo
 * mantiene vivo durante la reproducción, que es justo cuando hace falta: el
 * audio se sirve a través de él.
 */
const KEEP_ALIVE_MS = 20_000

/** Cada cuánto se guarda la posición en el almacenamiento local. */
const PERSIST_INTERVAL_MS = 4_000

function fisherYates(values: number[]): number[] {
  const result = [...values]

  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }

  return result
}

function initialVolume(): number {
  const stored = window.localStorage.getItem(VOLUME_KEY)

  if (stored === null) {
    return 0.8
  }

  const parsed = Number(stored)

  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : 0.8
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [queue, setQueue] = useState<Song[]>([])
  const [order, setOrder] = useState<number[]>([])
  const [cursor, setCursor] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolumeState] = useState(initialVolume)
  const [muted, setMuted] = useState(false)
  const [shuffle, setShuffle] = useState<boolean>(() => readShuffle())
  // Por defecto se repite la cola: es lo que se espera al darle a "reproducir"
  // en una lista (la lista se escucha en bucle).
  const [repeat, setRepeat] = useState<RepeatMode>(() => readRepeatMode())

  // Pista ya registrada en el historial. Evita contar dos veces la misma
  // canción cuando el usuario pausa y reanuda.
  const recordedSongRef = useRef<number | null>(null)
  // Posición a la que hay que saltar cuando cargan los metadatos (al
  // restaurar la sesión anterior).
  const pendingSeekRef = useRef<number | null>(null)
  // Marca de tiempo del último guardado del estado.
  const lastPersistRef = useRef(0)
  const queryClient = useQueryClient()
  const { isOnline, isDownloaded, markAccessed } = useOffline()
  const toast = useToast()

  const current = useMemo<Song | null>(() => {
    const queueIndex = order[cursor]

    return queueIndex !== undefined ? (queue[queueIndex] ?? null) : null
  }, [queue, order, cursor])

  const playQueue = useCallback(
    (songs: Song[], startIndex = 0) => {
      // Las canciones eliminadas no se reproducen: se quedan en la lista
      // (para que se vea que existen) pero el reproductor las salta.
      const playable = songs.filter((song) => !song.is_deleted)

      if (playable.length === 0) {
        toast.info('No hay canciones disponibles para reproducir.')

        return
      }

      const requested = songs[startIndex]
      const start =
        requested && !requested.is_deleted ? playable.indexOf(requested) : 0

      const indexes = playable.map((_, index) => index)

      setQueue(playable)

      if (shuffle) {
        const rest = indexes.filter((index) => index !== start)
        setOrder([start, ...fisherYates(rest)])
        setCursor(0)
      } else {
        setOrder(indexes)
        setCursor(start)
      }

      setIsPlaying(true)
    },
    [shuffle, toast],
  )

  const playSong = useCallback(
    (song: Song) => {
      if (song.is_deleted) {
        toast.info(`«${song.title}» ya no está disponible.`)

        return
      }

      if (current?.id === song.id) {
        setIsPlaying((playing) => !playing)

        return
      }

      // Una canción suelta se reproduce dentro del catálogo completo: así
      // "siguiente" lleva a otra canción y, con la repetición activada, la
      // música no se queda enganchada a la misma canción para siempre.
      const start = async () => {
        try {
          const catalogue = await api.songs({ per_page: 100 })
          const songs = catalogue.data ?? []

          if (songs.length > 0) {
            const index = songs.findIndex((item) => item.id === song.id)

            playQueue(songs, index >= 0 ? index : 0)

            return
          }
        } catch {
          // Sin catálogo no hay cola: se reproduce solo la canción.
        }

        playQueue([song])
      }

      void start()
    },
    [current, playQueue, toast],
  )

  const togglePlay = useCallback(() => {
    if (!current) {
      return
    }

    setIsPlaying((playing) => !playing)
  }, [current])

  const next = useCallback(() => {
    if (order.length === 0) {
      return
    }

    if (cursor + 1 < order.length) {
      setCursor(cursor + 1)

      return
    }

    if (repeat === 'all') {
      setCursor(0)
    } else {
      setIsPlaying(false)
    }
  }, [cursor, order.length, repeat])

  const previous = useCallback(() => {
    const audio = audioRef.current

    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0
      setCurrentTime(0)

      return
    }

    if (cursor > 0) {
      setCursor(cursor - 1)
    } else if (audio) {
      audio.currentTime = 0
      setCurrentTime(0)
    }
  }, [cursor])

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current

    if (!audio) {
      return
    }

    const limit = Number.isFinite(audio.duration) ? audio.duration : seconds
    const value = Math.min(Math.max(seconds, 0), limit)
    audio.currentTime = value
    setCurrentTime(value)
  }, [])

  const changeVolume = useCallback((value: number) => {
    const clamped = Math.min(1, Math.max(0, value))
    setVolumeState(clamped)
    setMuted(clamped === 0)
    window.localStorage.setItem(VOLUME_KEY, String(clamped))
  }, [])

  const toggleMute = useCallback(() => setMuted((value) => !value), [])

  const toggleShuffle = useCallback(() => {
    const enabled = !shuffle

    if (queue.length > 0 && current) {
      const currentQueueIndex = order[cursor]
      const indexes = queue.map((_, index) => index)

      if (enabled) {
        const rest = indexes.filter((index) => index !== currentQueueIndex)
        setOrder([currentQueueIndex, ...fisherYates(rest)])
        setCursor(0)
      } else {
        setOrder(indexes)
        setCursor(currentQueueIndex)
      }
    }

    setShuffle(enabled)
    writeShuffle(enabled)
  }, [shuffle, queue, order, cursor, current])

  const cycleRepeat = useCallback(() => {
    setRepeat((mode) => {
      const next = mode === 'off' ? 'all' : mode === 'all' ? 'one' : 'off'

      writeRepeatMode(next)

      return next
    })
  }, [])

  const addToQueue = useCallback(
    (song: Song) => {
      if (song.is_deleted) {
        return
      }

      if (queue.length === 0) {
        playQueue([song])

        return
      }

      if (queue.some((item) => item.id === song.id)) {
        return
      }

      setOrder((currentOrder) => [...currentOrder, queue.length])
      setQueue((currentQueue) => [...currentQueue, song])
    },
    [queue, playQueue],
  )

  const clearQueue = useCallback(() => {
    setQueue([])
    setOrder([])
    setCursor(0)
    setIsPlaying(false)
    setCurrentTime(0)
    setDuration(0)
    clearPlayerState()
  }, [])

  // Carga el audio cuando cambia la canción actual.
  useEffect(() => {
    const audio = audioRef.current

    if (!audio) {
      return
    }

    if (!current?.stream_url) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      setCurrentTime(0)
      setDuration(0)

      return
    }

    if (audio.dataset.songId === String(current.id)) {
      return
    }

    audio.dataset.songId = String(current.id)
    audio.src = current.stream_url
    audio.load()
    recordedSongRef.current = null
    setDuration(0)

    // Al restaurar la sesión anterior, la canción vuelve por donde estaba.
    // Se salta aquí (y no al cargar los metadatos) para que la posición no
    // dependa del orden en que lleguen los eventos del elemento de audio.
    const pending = pendingSeekRef.current

    if (pending !== null && pending > 0) {
      pendingSeekRef.current = null

      try {
        audio.currentTime = pending
      } catch {
        // Algunos navegadores rechazan saltar antes de tener datos: no es
        // grave, la canción empieza desde el principio.
      }

      setCurrentTime(pending)
    } else {
      setCurrentTime(0)
    }
  }, [current])

  // Sincroniza play/pause del elemento con el estado.
  useEffect(() => {
    const audio = audioRef.current

    if (!audio || !current?.stream_url) {
      return
    }

    if (isPlaying) {
      void audio.play().catch(() => setIsPlaying(false))
    } else {
      audio.pause()
    }
  }, [isPlaying, current])

  useEffect(() => {
    const audio = audioRef.current

    if (audio) {
      audio.volume = muted ? 0 : volume
    }
  }, [volume, muted])

  /**
   * Reproducción en segundo plano: el atributo `playsinline` y los permisos.
   *
   * iOS solo mantiene el audio en pantalla bloqueada si el elemento se
   * reproduce en línea (no a pantalla completa) y la sesión multimedia está
   * activa. En Android, lo que mantiene el proceso vivo es que haya una
   * sesión multimedia con metadatos.
   */
  useEffect(() => {
    const audio = audioRef.current

    if (!audio) {
      return
    }

    // `webkit-playsinline` es la forma antigua del atributo: se añade por
    // compatibilidad con versiones antiguas de iOS.
    audio.setAttribute('webkit-playsinline', 'true')
  }, [])

  // Media Session: metadatos y controles del sistema operativo/bloqueo.
  useEffect(() => {
    if (!('mediaSession' in navigator) || !current) {
      return
    }

    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: current.artist_name ?? 'Artista desconocido',
      album: current.album_title ?? '',
      artwork: current.cover_url
        ? [{ src: current.cover_url, sizes: '512x512', type: 'image/webp' }]
        : [],
    })

    navigator.mediaSession.setActionHandler('play', () => setIsPlaying(true))
    navigator.mediaSession.setActionHandler('pause', () => setIsPlaying(false))
    navigator.mediaSession.setActionHandler('nexttrack', next)
    navigator.mediaSession.setActionHandler('previoustrack', previous)
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (details.seekTime != null) {
        seek(details.seekTime)
      }
    })

    return () => {
      navigator.mediaSession.setActionHandler('play', null)
      navigator.mediaSession.setActionHandler('pause', null)
      navigator.mediaSession.setActionHandler('nexttrack', null)
      navigator.mediaSession.setActionHandler('previoustrack', null)
      navigator.mediaSession.setActionHandler('seekto', null)
    }
  }, [current, next, previous, seek])

  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused'
    }
  }, [isPlaying])

  /**
   * Posición de la sesión multimedia.
   *
   * Sin ella, la pantalla de bloqueo del móvil muestra la barra de progreso
   * vacía o congelada, y en Android el sistema puede creerse que no hay
   * nada reproduciéndose.
   */
  useEffect(() => {
    if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') {
      return
    }

    if (duration <= 0 || !Number.isFinite(duration)) {
      return
    }

    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.min(Math.max(currentTime, 0), duration),
      })
    } catch {
      // Algunos navegadores rechazan estados incoherentes: es inocuo.
    }
  }, [currentTime, duration, isPlaying])

  /**
   * El sistema puede pausar el audio por su cuenta (una llamada entrante, el
   * ahorro de energía del fabricante o el bloqueo de pantalla).
   *
   * Cuando la aplicación vuelve a primer plano se comprueba si el audio
   * sigue sonando y, si no, se reanuda: sin esto, la música se queda
   * callada para siempre después de una interrupción.
   */
  useEffect(() => {
    const onVisibilityChange = () => {
      const audio = audioRef.current

      if (!audio || !isPlaying) {
        return
      }

      if (document.visibilityState === 'visible' && audio.paused && current?.stream_url) {
        void audio.play().catch(() => undefined)
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [isPlaying, current])

  /**
   * Mantiene vivo el service worker mientras suena.
   *
   * El audio se sirve a través del service worker: si el navegador lo
   * termina por inactividad durante una canción larga, la reproducción se
   * corta a mitad.
   */
  useEffect(() => {
    if (!isPlaying) {
      return
    }

    const timer = window.setInterval(() => {
      navigator.serviceWorker?.controller?.postMessage({ type: 'PING' })
    }, KEEP_ALIVE_MS)

    return () => window.clearInterval(timer)
  }, [isPlaying])

  /**
   * Estado en segundo plano: con música sonando no se recarga la página.
   *
   * La actualización del service worker espera a que el usuario pare la
   * música (ver `lib/app-update.ts`).
   */
  useEffect(() => {
    setUpdateBlocked(isPlaying)
  }, [isPlaying])

  /**
   * Guarda la posición para poder retomarla.
   *
   * Si el sistema cierra la PWA (o el navegador mata la pestaña), al volver
   * a abrir la aplicación la canción sigue ahí, en el mismo punto.
   */
  useEffect(() => {
    if (!current) {
      return
    }

    const now = Date.now()

    if (now - lastPersistRef.current < PERSIST_INTERVAL_MS) {
      return
    }

    lastPersistRef.current = now

    writePlayerState({
      songId: current.id,
      position: currentTime,
      repeat,
      shuffle,
    })
  }, [current, currentTime, repeat, shuffle])

  /**
   * Restaura la última canción escuchada.
   *
   * No se reproduce sola (los navegadores bloquean la reproducción
   * automática sin que el usuario toque algo): se deja cargada y en su
   * posición, lista para seguir.
   */
  useEffect(() => {
    const saved = readPlayerState()

    if (!saved) {
      return
    }

    let cancelled = false

    void api
      .song(saved.songId)
      .then((song) => {
        if (cancelled || song.is_deleted) {
          return
        }

        setQueue([song])
        setOrder([0])
        setCursor(0)
        setIsPlaying(false)
        pendingSeekRef.current = saved.position

        if (saved.position > 5) {
          toast.info('Continuamos donde lo dejaste.')
        }
      })
      .catch(() => {
        // La canción ya no existe: se olvida el estado guardado.
        clearPlayerState()
      })

    return () => {
      cancelled = true
    }
  }, [toast])

  /**
   * Al terminar una canción: se repite la misma (modo "una") o se pasa a la
   * siguiente. Con la repetición de cola activada, `next` vuelve al
   * principio cuando se acaba la lista.
   */
  const handleEnded = useCallback(() => {
    const audio = audioRef.current

    if (repeat === 'one' && audio) {
      audio.currentTime = 0
      void audio.play()

      return
    }

    next()
  }, [repeat, next])

  /**
   * Registra la reproducción cuando el audio empieza a sonar de verdad.
   *
   * Se usa el evento `playing` y no el cambio de pista para no contar
   * canciones que el usuario nunca llegó a escuchar. La llamada es
   * "dispara y olvida": el reproductor no espera a la API y el backend
   * encola la escritura.
   *
   * Además marca la canción como usada: alimenta el LRU de las descargas
   * offline, para que lo que se escucha sea lo último que se expulsa.
   */
  const handlePlaying = useCallback(
    (event: SyntheticEvent<HTMLAudioElement>) => {
      const songId = Number(event.currentTarget.dataset.songId)

      if (!Number.isFinite(songId) || songId <= 0) {
        return
      }

      markAccessed(songId)

      // Pausar y reanudar no cuenta como una reproducción nueva.
      if (recordedSongRef.current === songId) {
        return
      }

      recordedSongRef.current = songId

      void api
        .recordPlay(songId)
        .then(() => {
          // La escritura está en cola: hay que dar margen al worker antes
          // de refrescar el carrusel, o se leería el historial sin la
          // canción recién escuchada.
          window.setTimeout(() => {
            void queryClient.invalidateQueries({ queryKey: ['history'] })
          }, 1200)
        })
        .catch(() => {
          // Perder una entrada del historial no debe interrumpir la música.
          recordedSongRef.current = null
        })
    },
    [queryClient, markAccessed],
  )

  const value = useMemo<PlayerContextValue>(
    () => ({
      queue,
      current,
      isPlaying,
      currentTime,
      duration,
      volume,
      muted,
      shuffle,
      repeat,
      playQueue,
      playSong,
      togglePlay,
      next,
      previous,
      seek,
      setVolume: changeVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeat,
      addToQueue,
      clearQueue,
    }),
    [
      queue,
      current,
      isPlaying,
      currentTime,
      duration,
      volume,
      muted,
      shuffle,
      repeat,
      playQueue,
      playSong,
      togglePlay,
      next,
      previous,
      seek,
      changeVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeat,
      addToQueue,
      clearQueue,
    ],
  )

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        preload="auto"
        // Sin `playsinline`, iOS abre el audio a pantalla completa y deja de
        // reproducir en segundo plano.
        playsInline
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onDurationChange={(event) => {
          const value = event.currentTarget.duration
          setDuration(Number.isFinite(value) ? value : 0)
        }}
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration
          setDuration(Number.isFinite(value) ? value : 0)
        }}
        onEnded={handleEnded}
        onPlaying={handlePlaying}
        // No se escucha el evento `pause` a propósito: al cambiar de fuente
        // el navegador emite `pause` (el algoritmo de carga pone el elemento
        // en pausa), y con ese manejador la siguiente canción se paraba
        // nada más empezar.
        onPlay={() => setIsPlaying(true)}
        onError={() => {
          setIsPlaying(false)

          // Sin conexión solo se puede escuchar lo descargado: avisar evita
          // que el usuario piense que la canción está rota.
          if (!isOnline && current && !isDownloaded(current.id)) {
            toast.info(
              `«${current.title}» no está disponible sin conexión. Descárgala para poder oírla.`,
            )
          }
        }}
        className="hidden"
      />
    </PlayerContext.Provider>
  )
}

export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext)

  if (!context) {
    throw new Error('usePlayer debe usarse dentro de PlayerProvider')
  }

  return context
}
