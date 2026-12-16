import { Link } from 'react-router-dom'
import {
  Disc3,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { Cover } from '../components/Cover'
import { EmptyState } from '../components/EmptyState'
import { LikeButton } from '../components/LikeButton'
import { usePlayer } from '../context/PlayerContext'
import { cn, formatDuration } from '../lib/format'

/**
 * "Reproducción actual".
 *
 * Es la versión grande de lo que se está oyendo: la carátula a tamaño grande,
 * los controles y los datos de la canción. Pensada primero para el móvil en
 * vertical (donde el reproductor de la barra es pequeño) pero también se ve
 * bien en escritorio.
 */
export function NowPlayingPage() {
  const {
    current,
    isPlaying,
    currentTime,
    duration,
    shuffle,
    repeat,
    volume,
    muted,
    togglePlay,
    next,
    previous,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
  } = usePlayer()

  if (!current) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-white">Reproducción actual</h1>

        <EmptyState
          icon={Music2}
          title="Elige una canción para empezar"
          description="Todavía no hay nada sonando. Busca algo en el catálogo y dale al play: aquí verás la portada, los controles y los datos de la canción."
          action={
            <Link to="/" className="btn-primary">
              Ir al inicio
            </Link>
          }
        />
      </div>
    )
  }

  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  const total = duration > 0 ? duration : 0
  const artistName = current.artist_name ?? 'Artista desconocido'

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white">Reproducción actual</h1>
        <p className="text-ink-300 mt-1 text-sm">Lo que está sonando ahora mismo.</p>
      </header>

      <section aria-label="Canción en reproducción" className="relative">
        {/* Degradado de fondo con la carátula: da profundidad sin ocupar
            espacio ni estorbar en pantallas pequeñas. */}
        <div
          className="from-accent/25 via-ink-900 to-ink-950 pointer-events-none absolute inset-x-4 -top-8 -z-10 h-72 rounded-[2rem] bg-gradient-to-b blur-2xl"
          aria-hidden="true"
        />

        <div className="mx-auto w-full max-w-sm">
          <Cover
            src={current.cover_url}
            alt={`Portada de ${current.title}`}
            className="aspect-square w-full shadow-2xl shadow-black/40"
            rounded="rounded-2xl"
            iconClassName="size-16"
          />
        </div>

        <div className="mt-6 text-center sm:text-left">
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {current.title}
          </h2>

          <p className="text-ink-300 mt-1 text-sm">
            {current.artist?.id ? (
              <Link
                to={`/artists/${current.artist.id}`}
                className="hover:text-accent-soft hover:underline"
              >
                {artistName}
              </Link>
            ) : (
              <span>{artistName}</span>
            )}
          </p>

          {current.album_title ? (
            <p className="text-ink-400 mt-0.5 text-sm">
              {current.album?.id ? (
                <Link
                  to={`/albums/${current.album.id}`}
                  className="hover:text-accent-soft hover:underline"
                >
                  {current.album_title}
                </Link>
              ) : (
                <span>{current.album_title}</span>
              )}
            </p>
          ) : null}
        </div>
      </section>

      <section aria-label="Controles de reproducción" className="space-y-5">
        <div className="flex items-center justify-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={toggleShuffle}
            className={cn('icon-btn', shuffle && 'text-accent-soft')}
            aria-label={shuffle ? 'Desactivar reproducción aleatoria' : 'Activar reproducción aleatoria'}
            aria-pressed={shuffle}
            title="Aleatorio"
          >
            <Shuffle className="size-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={previous}
            className="icon-btn"
            aria-label="Canción anterior"
            title="Anterior"
          >
            <SkipBack className="size-6 fill-current" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            className="bg-accent hover:bg-accent-strong flex size-14 items-center justify-center rounded-full text-white transition-colors"
            aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
          >
            {isPlaying ? (
              <Pause className="size-6 fill-current" aria-hidden="true" />
            ) : (
              <Play className="ml-0.5 size-6 fill-current" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={next}
            className="icon-btn"
            aria-label="Canción siguiente"
            title="Siguiente"
          >
            <SkipForward className="size-6 fill-current" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={cycleRepeat}
            className={cn('icon-btn', repeat !== 'off' && 'text-accent-soft')}
            aria-label={
              repeat === 'off'
                ? 'Activar repetición'
                : repeat === 'all'
                  ? 'Repetir una sola canción'
                  : 'Desactivar repetición'
            }
            aria-pressed={repeat !== 'off'}
            title={repeat === 'one' ? 'Repetir canción' : 'Repetir cola'}
          >
            {repeat === 'one' ? (
              <Repeat1 className="size-4" aria-hidden="true" />
            ) : (
              <Repeat className="size-4" aria-hidden="true" />
            )}
          </button>

          <LikeButton song={current} />
        </div>

        <div>
          <input
            type="range"
            min={0}
            max={total || 0}
            step={0.1}
            value={Math.min(currentTime, total || 0)}
            onChange={(event) => seek(Number(event.target.value))}
            className="h-1 w-full cursor-pointer"
            aria-label="Posición de reproducción"
            aria-valuetext={`${formatDuration(currentTime * 1000)} de ${formatDuration(total * 1000)}`}
          />

          <div className="text-ink-400 mt-1 flex justify-between text-xs tabular-nums">
            <span>{formatDuration(currentTime * 1000)}</span>
            <span>{formatDuration(total * 1000)}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleMute}
            className="icon-btn shrink-0"
            aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            aria-pressed={muted}
          >
            <VolumeIcon className="size-4" aria-hidden="true" />
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            className="h-1 w-full cursor-pointer"
            aria-label="Volumen"
          />
        </div>
      </section>

      <section
        aria-labelledby="datos-heading"
        className="border-ink-700/70 bg-ink-900/40 rounded-2xl border p-5"
      >
        <h3 id="datos-heading" className="text-sm font-semibold text-white">
          Información de la canción
        </h3>

        <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {current.album_title ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-400 text-xs">Álbum</dt>
              <dd className="truncate text-sm text-ink-100">{current.album_title}</dd>
            </div>
          ) : null}

          {current.year ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-400 text-xs">Año</dt>
              <dd className="text-sm text-ink-100">{current.year}</dd>
            </div>
          ) : null}

          {current.genre ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-400 text-xs">Género</dt>
              <dd className="truncate text-sm text-ink-100">{current.genre}</dd>
            </div>
          ) : null}

          {current.track_number ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-400 text-xs">Pista</dt>
              <dd className="text-sm text-ink-100">{current.track_number}</dd>
            </div>
          ) : null}

          {current.disc_number ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-400 text-xs">Disco</dt>
              <dd className="text-sm text-ink-100">{current.disc_number}</dd>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-400 text-xs">Duración</dt>
            <dd className="text-sm text-ink-100">{formatDuration(current.duration_ms)}</dd>
          </div>
        </dl>
      </section>

      {/*
        Huecos reservados para las lyrics y el vídeo.

        En una fase posterior esta zona se rellenará con la letra de la
        canción y con su clip de vídeo (si lo tiene). Se deja marcada ahora
        para que la maquetación de la página no cambie cuando llegue el
        contenido.
      */}
      <section
        aria-label="Letra"
        className="border-ink-700/70 bg-ink-900/40 rounded-2xl border p-5"
      >
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <Disc3 className="size-4 text-accent-soft" aria-hidden="true" />
          Letra
        </h3>
        <p className="text-ink-400 mt-2 text-sm">
          Las lyrics llegarán en una fase posterior.
        </p>
      </section>

      <section
        aria-label="Vídeo"
        className="border-ink-700/70 bg-ink-900/40 rounded-2xl border p-5"
      >
        <h3 className="text-sm font-semibold text-white">Vídeo</h3>
        <p className="text-ink-400 mt-2 text-sm">
          El vídeo de la canción llegará en una fase posterior.
        </p>
      </section>
    </div>
  )
}
