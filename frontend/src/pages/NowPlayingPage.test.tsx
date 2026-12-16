import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NowPlayingPage } from './NowPlayingPage'
import type { Song } from '../types'

const song: Song = {
  id: 7,
  title: 'Luna de Sangro',
  artist_name: 'Marta Rivera',
  album_title: 'Nocturno',
  track_number: 3,
  disc_number: 1,
  year: 2021,
  genre: 'Indie',
  duration_ms: 215000,
  cover_url: '/portadas/7.webp',
  stream_url: null,
  is_liked: false,
  created_at: null,
  artist: {
    id: 5,
    name: 'Marta Rivera',
    image_url: null,
    created_at: null,
  },
  album: {
    id: 2,
    title: 'Nocturno',
    year: 2021,
    cover_url: null,
    created_at: null,
  },
}

/**
 * Estado del reproductor.
 *
 * Se sustituye el contexto entero para poder probar la página con una
 * canción concreta (o sin ninguna) sin montar el reproductor real.
 */
const player = {
  current: null as Song | null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 0.8,
  muted: false,
  shuffle: false,
  repeat: 'off' as 'off' | 'all' | 'one',
  togglePlay: vi.fn(),
  next: vi.fn(),
  previous: vi.fn(),
  seek: vi.fn(),
  setVolume: vi.fn(),
  toggleMute: vi.fn(),
  toggleShuffle: vi.fn(),
  cycleRepeat: vi.fn(),
}

vi.mock('../context/PlayerContext', () => ({
  usePlayer: () => player,
}))

vi.mock('../context/LikesContext', () => ({
  useLikes: () => ({
    isLiked: () => false,
    toggleLike: vi.fn(),
    isPending: () => false,
  }),
}))

function renderPage() {
  return render(
    <MemoryRouter>
      <NowPlayingPage />
    </MemoryRouter>,
  )
}

describe('NowPlayingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    player.current = null
    player.isPlaying = false
    player.currentTime = 0
    player.duration = 0
    player.shuffle = false
    player.repeat = 'off'
  })

  it('muestra la canción que está sonando', () => {
    player.current = song

    renderPage()

    expect(screen.getByRole('heading', { name: 'Luna de Sangro' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Marta Rivera' })).toHaveAttribute(
      'href',
      '/artists/5',
    )
    expect(screen.getByRole('link', { name: 'Nocturno' })).toHaveAttribute('href', '/albums/2')
    expect(screen.getByText('3:35', { selector: 'dd' })).toBeInTheDocument()
  })

  it('muestra los controles de reproducción', () => {
    player.current = song

    renderPage()

    expect(screen.getByRole('button', { name: 'Canción anterior' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reproducir' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Canción siguiente' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Activar reproducción aleatoria' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Activar repetición' })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Posición de reproducción' })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Volumen' })).toBeInTheDocument()
  })

  it('invita a elegir una canción cuando no hay nada en reproducción', () => {
    renderPage()

    expect(screen.getByText('Elige una canción para empezar')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir al inicio' })).toBeInTheDocument()
  })
})
