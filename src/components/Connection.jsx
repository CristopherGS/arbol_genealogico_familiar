import { useMemo, useRef, useEffect, useState } from 'react'
import { Line } from '@react-three/drei'
import gsap from 'gsap'

const CARD_HALF_HEIGHT = 1.55

function buildPoints(from, to, type) {
  if (type === 'union') {
    return [
      [from[0], from[1], from[2]],
      [to[0], to[1], to[2]],
    ]
  }
  const startY = from[1] - CARD_HALF_HEIGHT * 0.2
  const endY = to[1] + CARD_HALF_HEIGHT
  const midY = (startY + endY) / 2
  return [
    [from[0], startY, from[2]],
    [from[0], midY, from[2]],
    [to[0], midY, to[2]],
    [to[0], endY, to[2]],
  ]
}

function densify(points, samplesPerSegment = 14) {
  const dense = []
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment
      dense.push([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ])
    }
  }
  dense.push(points[points.length - 1])
  return dense
}

export default function Connection({ from, to, type = 'descent', delay = 0, highlighted = false, dimmed = false }) {
  const [progress, setProgress] = useState(0)
  const tweenObj = useRef({ p: 0 })

  const fullPoints = useMemo(() => densify(buildPoints(from, to, type)), [from, to, type])

  const visiblePoints = useMemo(() => {
    const n = Math.max(2, Math.floor(progress * fullPoints.length))
    return fullPoints.slice(0, n)
  }, [progress, fullPoints])

  useEffect(() => {
    tweenObj.current.p = 0
    setProgress(0)
    const tween = gsap.to(tweenObj.current, {
      p: 1,
      duration: 1.1,
      delay,
      ease: 'power2.inOut',
      onUpdate: () => setProgress(tweenObj.current.p),
    })
    return () => tween.kill()
  }, [fullPoints, delay])

  let color
  let lineWidth
  let opacity

  if (type === 'union') {
    color = highlighted ? '#f1dfbd' : '#9c8866'
    lineWidth = highlighted ? 3.2 : 2.2
    opacity = highlighted ? 0.95 : 0.78
  } else {
    color = highlighted ? '#d9c7a1' : '#4a5560'
    lineWidth = highlighted ? 3.4 : 1.8
    opacity = highlighted ? 0.95 : 0.6
  }

  if (dimmed && !highlighted) opacity *= 0.35
  if (visiblePoints.length < 2) return null

  return (
    <group>
      <Line
        points={visiblePoints}
        color={color}
        lineWidth={lineWidth}
        transparent
        opacity={opacity}
        dashed={false}
      />
      {highlighted ? (
        <Line
          points={visiblePoints}
          color={color}
          lineWidth={lineWidth * 4}
          transparent
          opacity={0.12}
          dashed={false}
        />
      ) : null}
    </group>
  )
}
