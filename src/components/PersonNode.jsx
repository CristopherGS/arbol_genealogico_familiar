import { useEffect, useMemo, useRef, useState } from 'react'
import { RoundedBox, Text } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import gsap from 'gsap'
import { getInitials, getPhotoCandidates } from '../utils/photos.js'

function formatYears(person) {
  if (!person.born && !person.died) return ''
  if (person.born && person.died) return `${person.born} – ${person.died}`
  if (person.born) return `${person.born} – presente`
  return `† ${person.died}`
}

function createFallbackTexture(person) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 640
  const context = canvas.getContext('2d')
  const gradient = context.createLinearGradient(0, 0, 0, 640)
  const top = person.gender === 'F' ? '#3b2438' : '#23344b'
  const bottom = person.gender === 'F' ? '#1a1118' : '#11161f'
  gradient.addColorStop(0, top)
  gradient.addColorStop(1, bottom)
  context.fillStyle = gradient
  context.fillRect(0, 0, canvas.width, canvas.height)

  context.fillStyle = '#f3e8d0'
  context.font = '700 188px system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(getInitials(person), 256, 320)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}

function createPhotoTexture(image) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 640
  const context = canvas.getContext('2d')
  const imageRatio = image.width / image.height
  const targetRatio = canvas.width / canvas.height
  let sourceWidth = image.width
  let sourceHeight = image.height
  let sourceX = 0
  let sourceY = 0

  if (imageRatio > targetRatio) {
    sourceWidth = image.height * targetRatio
    sourceX = (image.width - sourceWidth) / 2
  } else {
    sourceHeight = image.width / targetRatio
    sourceY = (image.height - sourceHeight) / 2
  }

  context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}

function usePersonTexture(person) {
  const candidates = useMemo(() => getPhotoCandidates(person), [person])
  const [state, setState] = useState({ texture: null, hasPhoto: false })

  useEffect(() => {
    let cancelled = false
    let fallback = createFallbackTexture(person)
    let liveTexture = fallback
    setState({ texture: fallback, hasPhoto: false })

    function tryCandidate(index) {
      if (cancelled || index >= candidates.length) return
      const image = new Image()
      image.onload = () => {
        if (cancelled) return
        const photoTexture = createPhotoTexture(image)
        liveTexture?.dispose()
        liveTexture = photoTexture
        fallback = null
        setState({ texture: photoTexture, hasPhoto: true })
      }
      image.onerror = () => tryCandidate(index + 1)
      image.src = encodeURI(candidates[index])
    }
    tryCandidate(0)

    return () => {
      cancelled = true
      liveTexture?.dispose()
    }
  }, [candidates, person])

  return state
}

export default function PersonNode({ person, position, delay = 0, onSelect, selected, dimmed = false }) {
  const groupRef = useRef()
  const floatRef = useRef()
  const [hovered, setHovered] = useState(false)
  const { texture, hasPhoto } = usePersonTexture(person)

  const roleLabel = person.role || `Generación ${person.generation}`
  const accent = person.gender === 'F' ? '#e8b4c8' : '#cfb787'
  const frameColor = selected ? '#f1dfbd' : hovered ? '#c6b89a' : '#7a7268'
  const backColor = selected ? '#1f1b15' : '#141414'

  useEffect(() => {
    if (!groupRef.current) return
    gsap.fromTo(
      groupRef.current.position,
      { x: position[0], y: position[1] - 3, z: position[2] - 1.5 },
      {
        x: position[0],
        y: position[1],
        z: position[2],
        duration: 1.0,
        delay,
        ease: 'power3.out',
        overwrite: 'auto',
      },
    )
    gsap.fromTo(
      groupRef.current.scale,
      { x: 0.6, y: 0.6, z: 0.6 },
      { x: 1, y: 1, z: 1, duration: 0.9, delay, ease: 'back.out(1.4)', overwrite: 'auto' },
    )
  }, [position[0], position[1], position[2], delay])

  useEffect(() => {
    if (!floatRef.current) return
    gsap.to(floatRef.current.rotation, {
      y: hovered ? 0.14 : 0,
      duration: 0.45,
      ease: 'power3.out',
    })
    gsap.to(floatRef.current.scale, {
      x: selected ? 1.12 : hovered ? 1.06 : 1,
      y: selected ? 1.12 : hovered ? 1.06 : 1,
      z: selected ? 1.12 : hovered ? 1.06 : 1,
      duration: 0.35,
      ease: 'power2.out',
    })
  }, [hovered, selected])

  useFrame(({ clock }) => {
    if (!floatRef.current) return
    floatRef.current.position.y = Math.sin(clock.elapsedTime * 0.85 + delay * 2) * 0.04
  })

  const opacity = dimmed && !selected ? 0.3 : 1

  return (
    <group
      ref={groupRef}
      onPointerOver={(event) => {
        event.stopPropagation()
        setHovered(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered(false)
        document.body.style.cursor = 'auto'
      }}
      onClick={(event) => {
        event.stopPropagation()
        onSelect?.(person)
      }}
    >
      <group ref={floatRef}>
        {/* Shadow plate */}
        <RoundedBox position={[0, 0, -0.18]} args={[2.18, 3.18, 0.16]} radius={0.06} smoothness={3}>
          <meshStandardMaterial color="#050505" metalness={0.1} roughness={0.9} transparent opacity={opacity} />
        </RoundedBox>

        {/* Frame */}
        <RoundedBox position={[0, 0, -0.05]} args={[2.04, 3.02, 0.1]} radius={0.05} smoothness={3}>
          <meshStandardMaterial
            color={frameColor}
            emissive={selected ? accent : '#000'}
            emissiveIntensity={selected ? 0.35 : 0}
            metalness={0.55}
            roughness={0.32}
            transparent
            opacity={opacity}
          />
        </RoundedBox>

        {/* Inner card */}
        <RoundedBox position={[0, 0, 0.0]} args={[1.92, 2.9, 0.06]} radius={0.04} smoothness={3}>
          <meshStandardMaterial color={backColor} metalness={0.15} roughness={0.6} transparent opacity={opacity} />
        </RoundedBox>

        {/* Photo (dominante: ocupa casi toda la tarjeta) */}
        <mesh position={[0, 0.24, 0.06]}>
          <planeGeometry args={[1.84, 2.2]} />
          <meshBasicMaterial
            key={texture?.uuid || 'empty'}
            map={texture}
            color={hasPhoto ? '#ffffff' : '#fff'}
            toneMapped={false}
            transparent
            opacity={opacity}
          />
        </mesh>

        {/* Role banner top */}
        <mesh position={[0, 1.345, 0.07]}>
          <planeGeometry args={[1.84, 0.21]} />
          <meshBasicMaterial color={selected ? accent : '#1a1a1a'} transparent opacity={opacity} toneMapped={false} />
        </mesh>
        <Text
          position={[0, 1.345, 0.1]}
          fontSize={0.1}
          color={selected ? '#171513' : accent}
          anchorX="center"
          anchorY="middle"
          maxWidth={1.7}
          letterSpacing={0.08}
        >
          {roleLabel.toUpperCase()}
        </Text>

        {/* Name area bottom */}
        <Text
          position={[0, -1.0, 0.07]}
          fontSize={0.185}
          color="#f8f3e8"
          anchorX="center"
          anchorY="middle"
          maxWidth={1.8}
          textAlign="center"
        >
          {person.name}
        </Text>
        <Text
          position={[0, -1.24, 0.07]}
          fontSize={0.105}
          color="#c9beb0"
          anchorX="center"
          anchorY="middle"
          maxWidth={1.8}
          textAlign="center"
        >
          {person.surname}
        </Text>

        {formatYears(person) ? (
          <Text
            position={[0, -1.4, 0.07]}
            fontSize={0.075}
            color={accent}
            anchorX="center"
            anchorY="middle"
            maxWidth={1.8}
          >
            {formatYears(person)}
          </Text>
        ) : null}
      </group>
    </group>
  )
}
