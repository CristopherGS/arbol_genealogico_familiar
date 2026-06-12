import { useCallback, useEffect, useMemo, useState } from 'react'
import data from '../data/familyTree.json'
import collageManifest from '../data/collageManifest.json'

const SLIDE_DURATION = 4500

function gatherAllPhotos() {
  const photos = []

  // Photos from familyTree.json (each person)
  for (const person of data.people) {
    if (!person.photos?.length) continue
    const name = `${person.name} ${person.surname}`
    for (const src of person.photos) {
      photos.push({ src, label: name })
    }
  }

  // Photos from public/collage/ (dropped directly into the folder)
  for (const src of collageManifest) {
    photos.push({ src, label: '' })
  }

  return photos
}

function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export default function PhotoCollage({ onClose }) {
  const allPhotos = useMemo(() => shuffle(gatherAllPhotos()), [])
  const [photos] = useState(allPhotos)
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [rev, setRev] = useState(0)

  const go = useCallback((dir) => {
    setIndex(i => (i + dir + photos.length) % photos.length)
    setRev(r => r + 1)
  }, [photos.length])

  useEffect(() => {
    if (!playing || photos.length === 0) return
    const t = setTimeout(() => go(1), SLIDE_DURATION)
    return () => clearTimeout(t)
  }, [playing, index, photos.length, go])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === ' ') { e.preventDefault(); setPlaying(p => !p) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, go])

  if (photos.length === 0) {
    return (
      <div className="slideshow-overlay">
        <div className="slideshow-empty">
          <p className="eyebrow">Álbum familiar</p>
          <p>Aún no hay fotos. Agrega imágenes a <code>public/collage/</code> o defínelas en cada persona del JSON.</p>
          <button className="ghost-btn" onClick={onClose}>Cerrar</button>
        </div>
        <button className="slideshow-close" onClick={onClose} aria-label="Cerrar">×</button>
      </div>
    )
  }

  const current = photos[index]

  return (
    <div className="slideshow-overlay">
      {/* Blurred background — key forces remount so bgFadeIn runs on each photo */}
      <div
        key={`bg-${index}`}
        className="slideshow-bg"
        style={{ backgroundImage: `url(${encodeURI(current.src)})` }}
      />

      {/* Progress bar */}
      <div className="slideshow-progress-wrap">
        <div
          key={`prog-${rev}`}
          className="slideshow-progress-bar"
          style={{
            '--dur': `${SLIDE_DURATION}ms`,
            animationPlayState: playing ? 'running' : 'paused',
          }}
        />
      </div>

      {/* Main photo */}
      <div className="slideshow-stage">
        <div key={`wrap-${rev}`} className="slideshow-photo-wrap">
          <img
            src={encodeURI(current.src)}
            alt={current.label || 'Foto familiar'}
            className="slideshow-photo"
            style={{ '--dur': `${SLIDE_DURATION}ms` }}
          />
        </div>
      </div>

      {/* Caption */}
      {current.label && (
        <div className="slideshow-caption" key={`cap-${rev}`}>
          <span className="slideshow-caption-eyebrow">Familia Segura · de la Cruz</span>
          <strong className="slideshow-caption-name">{current.label}</strong>
        </div>
      )}

      {/* Counter */}
      <div className="slideshow-counter">{index + 1} / {photos.length}</div>

      {/* Controls */}
      <div className="slideshow-controls">
        <button onClick={() => go(-1)} className="slideshow-btn" aria-label="Anterior">‹</button>
        <button
          onClick={() => setPlaying(p => !p)}
          className="slideshow-btn slideshow-btn--play"
          aria-label={playing ? 'Pausar' : 'Reproducir'}
        >
          {playing ? '❚❚' : '▶'}
        </button>
        <button onClick={() => go(1)} className="slideshow-btn" aria-label="Siguiente">›</button>
      </div>

      {/* Close */}
      <button className="slideshow-close" onClick={onClose} aria-label="Cerrar presentación">×</button>
    </div>
  )
}
