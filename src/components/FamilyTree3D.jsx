import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'
import gsap from 'gsap'
import PersonNode from './PersonNode.jsx'
import Connection from './Connection.jsx'
import PhotoCollage from './PhotoCollage.jsx'
import { buildEdges, computeLayout, LAYOUT_CONSTANTS } from '../utils/layout.js'
import { getInitials, getPhotoCandidates } from '../utils/photos.js'
import data from '../data/familyTree.json'

function fullName(person) {
  return `${person.name} ${person.surname}`.trim()
}

function formatLife(person) {
  if (!person.born && !person.died) return 'Fechas por agregar'
  if (person.born && person.died) return `${person.born} – ${person.died}`
  if (person.born) return `${person.born} – presente`
  return `† ${person.died}`
}

function roleLabel(person) {
  return person.role || `Generación ${person.generation}`
}

function getRelativeIds(person, people, unions) {
  if (!person) return new Set()
  const ids = new Set([person.id])
  for (const id of person.parents || []) ids.add(id)
  for (const other of people) {
    if (other.parents?.includes(person.id)) ids.add(other.id)
  }
  for (const union of unions || []) {
    if (union.partners?.includes(person.id)) {
      for (const partnerId of union.partners) ids.add(partnerId)
    }
  }
  return ids
}

/**
 * Convierte el árbol en diapositivas de presentación:
 * - Ancestros (con nietos): diapositiva de pareja.
 * - Últimas ramas: diapositiva de familia completa (persona + esposa(s) + hijos).
 */
function buildSlides(people, unions) {
  const peopleById = new Map(people.map((p) => [p.id, p]))
  const childrenOf = (id) => people.filter((p) => p.parents?.includes(id))
  const partnersOf = (id) =>
    (unions || [])
      .filter((u) => u.partners?.includes(id))
      .map((u) => u.partners.find((x) => x !== id))
      .filter((pid) => peopleById.has(pid))

  const covered = new Set()
  const slides = []

  for (const person of people) {
    if (covered.has(person.id)) continue

    const partnerIds = partnersOf(person.id)
    const children = childrenOf(person.id)
    const hasGrandchildren = children.some((child) => childrenOf(child.id).length > 0)

    if (children.length && !hasGrandchildren) {
      // Familia completa: persona + parejas + hijos en una sola diapositiva
      const ids = [person.id, ...partnerIds, ...children.map((c) => c.id)]
      ids.forEach((id) => covered.add(id))
      const partnerNames = partnerIds.map((id) => peopleById.get(id)?.name).filter(Boolean)
      slides.push({
        type: 'family',
        headId: person.id,
        ids,
        title: `Familia de ${person.name} ${person.surname}`,
        subtitle: partnerNames.length
          ? `Con ${partnerNames.join(', ')} · ${children.length} hijo${children.length === 1 ? '' : 's'}`
          : `${children.length} hijo${children.length === 1 ? '' : 's'}`,
      })
    } else if (children.length) {
      // Pareja fundadora / ancestros
      const ids = [person.id, ...partnerIds]
      ids.forEach((id) => covered.add(id))
      const partner = partnerIds.length ? peopleById.get(partnerIds[0]) : null
      slides.push({
        type: 'couple',
        headId: person.id,
        ids,
        title: partner ? `${person.name} y ${partner.name}` : fullName(person),
        subtitle: partner
          ? `${roleLabel(person)} · ${roleLabel(partner)}`
          : roleLabel(person),
      })
    } else {
      covered.add(person.id)
      slides.push({
        type: 'person',
        headId: person.id,
        ids: [person.id],
        title: fullName(person),
        subtitle: roleLabel(person),
      })
    }
  }

  return slides
}

function frameBox(camera, size, box, margin = 1.2) {
  const fov = camera.fov * (Math.PI / 180)
  const aspect = size.width / size.height
  const distH = (box.height / 2) / Math.tan(fov / 2)
  const distW = (box.width / 2) / (Math.tan(fov / 2) * aspect)
  const distance = Math.max(distH, distW, 4.5) * margin
  return {
    camPos: new THREE.Vector3(box.center.x, box.center.y + box.height * 0.04, distance),
    target: new THREE.Vector3(box.center.x, box.center.y, 0),
  }
}

function CameraDirector({ targetPosition, focusBox, controlsRef, overviewBox, panelOpen = false }) {
  const { camera, size } = useThree()
  const lastKeyRef = useRef(null)

  useEffect(() => {
    if (!controlsRef.current) return

    let endCamPos
    let endTarget
    let duration = 1.9

    if (focusBox) {
      const framed = frameBox(camera, size, focusBox, 1.32)
      endCamPos = framed.camPos
      endTarget = framed.target
      // Deja aire abajo para la barra de reproducción
      endCamPos.y += focusBox.height * 0.04
      endTarget.y -= focusBox.height * 0.05
    } else if (targetPosition) {
      const target = new THREE.Vector3(...targetPosition)
      const dist = size.width < 760 ? 8.5 : 6.4
      const lift = size.width < 760 ? 1.1 : 0.6
      // Si el panel lateral está abierto, corre el encuadre para que
      // la tarjeta quede a la derecha del panel y no detrás de él
      const panelShift = panelOpen && size.width >= 760 ? -1.8 : 0
      endCamPos = target.clone().add(new THREE.Vector3(panelShift, lift, dist))
      endTarget = target.clone().add(new THREE.Vector3(panelShift, 0, 0))
    } else if (overviewBox) {
      const framed = frameBox(camera, size, overviewBox, 1.18)
      endCamPos = framed.camPos
      endTarget = framed.target
      duration = 2.2
    } else {
      return
    }

    const key = `${endCamPos.toArray().join(',')}|${endTarget.toArray().join(',')}`
    if (lastKeyRef.current === key) return
    lastKeyRef.current = key

    gsap.to(camera.position, {
      x: endCamPos.x,
      y: endCamPos.y,
      z: endCamPos.z,
      duration,
      ease: 'power3.inOut',
    })

    gsap.to(controlsRef.current.target, {
      x: endTarget.x,
      y: endTarget.y,
      z: endTarget.z,
      duration,
      ease: 'power3.inOut',
      onUpdate: () => controlsRef.current?.update(),
    })
  }, [camera, controlsRef, size.width, size.height, targetPosition, focusBox, overviewBox, panelOpen])

  return null
}

function boxFromPositions(positionsList) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const pos of positionsList) {
    if (pos[0] < minX) minX = pos[0]
    if (pos[0] > maxX) maxX = pos[0]
    if (pos[1] < minY) minY = pos[1]
    if (pos[1] > maxY) maxY = pos[1]
  }
  if (minX === Infinity) return null
  const width = maxX - minX + LAYOUT_CONSTANTS.CARD_WIDTH * 1.6
  const height = maxY - minY + 4.2
  return {
    center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
    width,
    height,
    bounds: { minX, maxX, minY, maxY },
  }
}

function PhotoPreview({ person, compact = false }) {
  const [failed, setFailed] = useState(false)
  const [candidateIndex, setCandidateIndex] = useState(0)
  const candidates = useMemo(
    () => (person?.photos?.length ? person.photos : getPhotoCandidates(person)),
    [person],
  )

  useEffect(() => {
    setFailed(false)
    setCandidateIndex(0)
  }, [person])

  useEffect(() => {
    if (!person || candidates.length <= 1 || failed) return undefined
    const interval = window.setInterval(() => {
      setCandidateIndex((current) => (current + 1) % candidates.length)
    }, 3200)
    return () => window.clearInterval(interval)
  }, [candidates.length, failed, person])

  if (!person) return null
  const currentPhoto = candidates[candidateIndex]

  return (
    <div className={compact ? 'portrait-stack compact' : 'portrait-stack'}>
      <div className="portrait">
        {currentPhoto && !failed ? (
          <img
            src={currentPhoto}
            alt={`Foto de ${fullName(person)}`}
            onError={() => {
              if (candidateIndex < candidates.length - 1) {
                setCandidateIndex((current) => current + 1)
              } else {
                setFailed(true)
              }
            }}
          />
        ) : (
          <span>{getInitials(person)}</span>
        )}
      </div>
      {candidates.length > 1 && !failed && !compact ? (
        <div className="photo-strip">
          <span>{candidateIndex + 1} / {candidates.length}</span>
          <div className="photo-actions">
            <button type="button" onClick={() => setCandidateIndex((c) => (c - 1 + candidates.length) % candidates.length)} aria-label="Foto anterior">‹</button>
            <button type="button" onClick={() => setCandidateIndex((c) => (c + 1) % candidates.length)} aria-label="Foto siguiente">›</button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function FamilyList({ title, items, empty, onSelect }) {
  return (
    <div className="family-section">
      <h3>{title}</h3>
      {items.length ? (
        <div className="family-links">
          {items.map((person) => (
            <button key={person.id} type="button" onClick={() => onSelect(person)}>
              <span>{roleLabel(person)}</span>
              <strong>{fullName(person)}</strong>
            </button>
          ))}
        </div>
      ) : (
        <p>{empty}</p>
      )}
    </div>
  )
}

export default function FamilyTree3D() {
  const controlsRef = useRef()
  const audioRef = useRef(null)
  const [selected, setSelected] = useState(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [slideIndex, setSlideIndex] = useState(0)
  const [slideMode, setSlideMode] = useState(false)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [secondsPerSlide, setSecondsPerSlide] = useState(() => {
    const saved = Number(window.localStorage.getItem('slideSeconds'))
    if (saved >= 2 && saved <= 30) return saved
    return data.presentation?.secondsPerPerson || 6
  })
  const [remaining, setRemaining] = useState(0)
  const [showCollage, setShowCollage] = useState(false)

  const people = data.people
  const unions = data.unions || []
  const positions = useMemo(() => computeLayout(people, unions), [people, unions])
  const edges = useMemo(() => buildEdges(people, unions), [people, unions])
  const slides = useMemo(() => buildSlides(people, unions), [people, unions])
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])

  const activeSlide = slideMode ? slides[slideIndex % slides.length] : null

  // Ids resaltados: en modo presentación, toda la familia de la diapositiva;
  // en selección manual, los parientes directos.
  const relatedIds = useMemo(() => {
    if (activeSlide) return new Set(activeSlide.ids)
    return getRelativeIds(selected, people, unions)
  }, [activeSlide, selected, people, unions])

  const selectedPosition = selected ? positions.get(selected.id) : null
  const selectedParents = useMemo(
    () => selected?.parents?.map((id) => peopleById.get(id)).filter(Boolean) || [],
    [peopleById, selected],
  )
  const selectedPartners = useMemo(
    () => selected
      ? unions
        .filter((u) => u.partners?.includes(selected.id))
        .map((u) => u.partners.find((id) => id !== selected.id))
        .map((id) => peopleById.get(id))
        .filter(Boolean)
      : [],
    [peopleById, selected, unions],
  )
  const selectedChildren = useMemo(
    () => selected ? people.filter((p) => p.parents?.includes(selected.id)) : [],
    [people, selected],
  )

  const overviewBox = useMemo(() => {
    const box = boxFromPositions([...positions.values()])
    if (!box) return null
    return { ...box, height: box.height + 1 }
  }, [positions])

  // Encuadre del grupo familiar activo (varias tarjetas a la vez)
  const slideBox = useMemo(() => {
    if (!activeSlide || activeSlide.ids.length < 2) return null
    const slidePositions = activeSlide.ids
      .map((id) => positions.get(id))
      .filter(Boolean)
    return boxFromPositions(slidePositions)
  }, [activeSlide, positions])

  // Avance automático con cuenta regresiva; las familias duran más tiempo
  useEffect(() => {
    if (!isPlaying || !slides.length) return undefined

    const slide = slides[slideIndex % slides.length]
    setSlideMode(true)
    setSelected(peopleById.get(slide.headId) || null)

    const seconds = slide.type === 'family'
      ? secondsPerSlide * 1.8
      : secondsPerSlide

    const endAt = Date.now() + seconds * 1000
    setRemaining(seconds)

    const tick = window.setInterval(() => {
      const left = Math.max(0, (endAt - Date.now()) / 1000)
      setRemaining(left)
      if (left <= 0) {
        window.clearInterval(tick)
        setSlideIndex((current) => (current + 1) % slides.length)
      }
    }, 100)

    return () => window.clearInterval(tick)
  }, [isPlaying, slides, slideIndex, secondsPerSlide, peopleById])

  function changeSpeed(delta) {
    setSecondsPerSlide((current) => {
      const next = Math.min(30, Math.max(2, current + delta))
      window.localStorage.setItem('slideSeconds', String(next))
      return next
    })
  }

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    if (isPlaying) {
      audio.volume = 0.42
      audio.play().then(() => setAudioBlocked(false)).catch(() => setAudioBlocked(true))
    } else {
      audio.pause()
    }
  }, [isPlaying])

  function selectPerson(person) {
    setSlideMode(false)
    setIsPlaying(false)
    setSelected((current) => (current?.id === person.id ? null : person))
    const index = slides.findIndex((slide) => slide.ids.includes(person.id))
    if (index >= 0) setSlideIndex(index)
  }

  function togglePresentation() {
    if (!isPlaying) {
      setSlideMode(true)
      const slide = slides[slideIndex % slides.length]
      setSelected(peopleById.get(slide.headId) || null)
    }
    setIsPlaying((current) => !current)
  }

  function moveSlide(step) {
    const nextIndex = (slideIndex + step + slides.length) % slides.length
    setSlideIndex(nextIndex)
    setSlideMode(true)
    setSelected(peopleById.get(slides[nextIndex].headId) || null)
  }

  function resetView() {
    setSelected(null)
    setIsPlaying(false)
    setSlideMode(false)
  }

  const currentSlide = slides[slideIndex % slides.length]
  const currentDuration = currentSlide?.type === 'family'
    ? secondsPerSlide * 1.8
    : secondsPerSlide

  return (
    <div className="canvas-wrap">
      <Canvas
        camera={{ position: [0, 4, 60], fov: 45 }}
        shadows
        dpr={[1, 1.8]}
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#080a0d']} />
        <fog attach="fog" args={['#080a0d', 35, 130]} />

        <ambientLight intensity={0.55} />
        <directionalLight position={[6, 12, 8]} intensity={1.1} castShadow />
        <pointLight position={[-12, 4, 10]} intensity={0.5} color="#e7d2ad" />
        <pointLight position={[12, 6, -8]} intensity={0.4} color="#8aa3c2" />

        <Suspense fallback={null}>
          <Stars radius={120} depth={50} count={1000} factor={2.5} fade speed={0.18} />
          <Environment preset="city" />

          {overviewBox && (
            <>
              <ContactShadows
                position={[overviewBox.center.x, overviewBox.bounds.minY - 2.5, 0]}
                opacity={0.32}
                scale={overviewBox.width + 8}
                blur={3}
                far={6}
              />
              <mesh
                position={[overviewBox.center.x, overviewBox.bounds.minY - 2.6, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                receiveShadow
              >
                <planeGeometry args={[overviewBox.width + 20, 30]} />
                <meshStandardMaterial color="#0d0e10" metalness={0.2} roughness={0.85} />
              </mesh>
            </>
          )}

          {edges.map((edge, index) => {
            let from
            if (edge.type === 'union') {
              from = positions.get(edge.from)
            } else {
              const parentPos = positions.get(edge.from)
              if (!parentPos) return null
              const target = peopleById.get(edge.to)
              const coParentId = target?.parents?.find((pid) => pid !== edge.from)
              const coParentPos = coParentId ? positions.get(coParentId) : null
              from = coParentPos
                ? [(parentPos[0] + coParentPos[0]) / 2, parentPos[1], parentPos[2]]
                : parentPos
            }
            const to = positions.get(edge.to)
            if (!from || !to) return null

            const isRelated = (selected || activeSlide)
              && relatedIds.has(edge.from) && relatedIds.has(edge.to)
            const dimmed = (selected || activeSlide) && !isRelated
            const baseDelay = edge.type === 'union' ? 0.4 : 0.9

            return (
              <Connection
                key={`${edge.from}-${edge.to}-${index}`}
                from={from}
                to={to}
                type={edge.type}
                delay={baseDelay + Math.min(index, 30) * 0.03}
                highlighted={isRelated}
                dimmed={dimmed}
              />
            )
          })}

          {people.map((person, index) => {
            const position = positions.get(person.id)
            if (!position) return null
            const dimmed = (selected || activeSlide) ? !relatedIds.has(person.id) : false
            return (
              <PersonNode
                key={person.id}
                person={person}
                position={position}
                delay={person.generation * 0.18 + Math.min(index, 30) * 0.02}
                selected={selected?.id === person.id}
                dimmed={dimmed}
                onSelect={selectPerson}
              />
            )
          })}

          <CameraDirector
            targetPosition={!slideBox ? selectedPosition : null}
            focusBox={slideBox}
            controlsRef={controlsRef}
            overviewBox={!selected && !activeSlide ? overviewBox : null}
            panelOpen={!slideMode && !!selected}
          />
        </Suspense>

        <OrbitControls
          ref={controlsRef}
          enablePan
          enableZoom
          enableRotate
          minDistance={4}
          maxDistance={120}
          maxPolarAngle={Math.PI / 1.85}
          enableDamping
          dampingFactor={0.08}
        />
      </Canvas>

      <audio ref={audioRef} src={data.presentation?.music} loop preload="auto" />

      <header className="hud-top">
        <p className="eyebrow">Memoria familiar</p>
        <h1>Familia Segura · de la Cruz</h1>
        <p className="hud-help">Arrastra para girar · rueda para zoom · clic en una tarjeta</p>
      </header>

      <div className="top-actions">
        <button type="button" onClick={resetView} className="ghost-btn">Vista general</button>
        <button type="button" onClick={() => setShowCollage(true)} className="ghost-btn ghost-btn--photos">
          Fotos
        </button>
      </div>

      <section className="player-bar" aria-label="Controles de presentación">
        <div className="player-nav">
          <button type="button" className="player-btn" onClick={() => moveSlide(-1)} aria-label="Anterior">‹</button>
          <button type="button" className="play-button" onClick={togglePresentation} aria-label={isPlaying ? 'Pausar' : 'Reproducir'}>
            {isPlaying ? '❚❚' : '▶'}&nbsp;{isPlaying ? 'Pausar' : 'Reproducir'}
          </button>
          <button type="button" className="player-btn" onClick={() => moveSlide(1)} aria-label="Siguiente">›</button>
        </div>

        <div className="progress-copy">
          <strong>
            {slideMode && currentSlide
              ? currentSlide.title
              : selected
                ? fullName(selected)
                : 'Presentación de la familia'}
          </strong>
          <span>
            {slideMode && currentSlide
              ? `${currentSlide.subtitle} · ${(slideIndex % slides.length) + 1} de ${slides.length}`
              : selected
                ? roleLabel(selected)
                : `${slides.length} momentos · familias completas`}
          </span>
        </div>

        {isPlaying && currentDuration > 0 ? (
          <div className="countdown" title="Tiempo para el siguiente cambio">
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <circle className="ring-bg" cx="18" cy="18" r="15.5" />
              <circle
                className="ring-fg"
                cx="18"
                cy="18"
                r="15.5"
                strokeDasharray={`${(remaining / currentDuration) * 97.4} 97.4`}
              />
            </svg>
            <span>{Math.ceil(remaining)}</span>
          </div>
        ) : null}

        <div className="speed-control" title="Segundos por diapositiva">
          <button type="button" onClick={() => changeSpeed(-1)} aria-label="Más rápido">−</button>
          <span>{secondsPerSlide}s</span>
          <button type="button" onClick={() => changeSpeed(1)} aria-label="Más lento">+</button>
        </div>
      </section>

      {audioBlocked && isPlaying && (
        <div className="audio-hint">Haz clic en cualquier lugar para activar el audio</div>
      )}

      {showCollage && <PhotoCollage onClose={() => setShowCollage(false)} />}

      {/* En presentación: leyenda compacta que no tapa el árbol */}
      {slideMode && selected && currentSlide && (
        <aside className="slide-caption">
          <PhotoPreview person={selected} compact />
          <div className="slide-caption-copy">
            <p className="panel-role">{currentSlide.type === 'family' ? 'Familia' : roleLabel(selected)}</p>
            <h2>{currentSlide.title}</h2>
            <p className="meta">{currentSlide.subtitle}</p>
          </div>
        </aside>
      )}

      {/* Clic manual: panel completo con toda la información */}
      {!slideMode && selected && (
        <aside className="hud-panel">
          <button className="close" onClick={() => { setSelected(null); setSlideMode(false); setIsPlaying(false) }} aria-label="Cerrar">×</button>
          <div className="profile-layout">
            <PhotoPreview person={selected} />
            <div className="profile-copy">
              <p className="panel-role">{roleLabel(selected)}</p>
              <h2>{fullName(selected)}</h2>
              <p className="meta">{formatLife(selected)}</p>
              {selected.bio ? <p className="bio">{selected.bio}</p> : null}
              {selected.location ? <p className="meta">📍 {selected.location}</p> : null}
            </div>
          </div>
          <div className="family-context">
            <FamilyList title="Padres" items={selectedParents} empty="Sin padres registrados" onSelect={selectPerson} />
            <FamilyList title="Parejas" items={selectedPartners} empty="Sin pareja registrada" onSelect={selectPerson} />
            <FamilyList title="Hijos" items={selectedChildren} empty="Sin hijos registrados" onSelect={selectPerson} />
          </div>
        </aside>
      )}
    </div>
  )
}
