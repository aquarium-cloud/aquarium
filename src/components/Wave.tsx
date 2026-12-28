import { useEffect, useId, useRef } from 'react'

// Columns from the right, rows from the top, opacity.
const highlights = [
  [2, 1, 0.1],
  [5, 2, 0.07],
  [6, 1, 0.12],
  [6, 3, 0.14],
  [8, 2, 0.08],
]

// Grid Pattern (Magic UI) with the pointer interaction from Pixel Trail (Fancy Components).
// Eight reusable cells keep the cost independent of the size of the surface.
export function Wave({ cell = 20 }: { cell?: number }) {
  const id = useId()
  const layer = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const surface = layer.current
    const host = surface?.parentElement
    if (!surface || !host) return

    const motion = window.matchMedia('(prefers-reduced-motion: no-preference) and (any-hover: hover)')
    const tiles = surface.querySelectorAll('g > rect')
    let cursor = 0
    let lastX = -1
    let lastY = -1

    const draw = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.target !== host) return
      const bounds = surface.getBoundingClientRect()
      if (event.clientY < bounds.top || event.clientY >= bounds.bottom) return
      const x = bounds.width - Math.ceil((bounds.right - event.clientX) / cell) * cell
      const y = Math.floor((event.clientY - bounds.top) / cell) * cell
      if (lastX === x && lastY === y) return
      lastX = x
      lastY = y
      const tile = tiles[cursor++ % tiles.length]
      tile.getAnimations().forEach((a) => a.cancel())
      tile.setAttribute('x', String(x))
      tile.setAttribute('y', String(y))
      tile.animate([{ opacity: 0.19 }, { opacity: 0 }], { duration: 540, easing: 'ease-out' })
    }

    const stop = () => {
      host.removeEventListener('pointermove', draw)
      tiles.forEach((tile) => tile.getAnimations().forEach((a) => a.cancel()))
    }
    const sync = () => {
      if (motion.matches) host.addEventListener('pointermove', draw)
      else stop()
    }
    sync()
    motion.addEventListener('change', sync)
    return () => {
      motion.removeEventListener('change', sync)
      stop()
    }
  }, [cell])

  return (
    <div ref={layer} className="wave" aria-hidden="true">
      <svg width="100%" height="100%">
        <defs>
          <pattern id={id} x="100%" width={cell} height={cell} patternUnits="userSpaceOnUse">
            <path d={`M.5 ${cell}V.5H${cell}`} fill="none" stroke="currentColor" strokeOpacity=".09" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
        {highlights.map(([x, y, opacity]) => (
          <rect
            key={`${x}-${y}`}
            x="100%"
            y={cell * y}
            transform={`translate(${-cell * x})`}
            width={cell}
            height={cell}
            fill="currentColor"
            opacity={opacity}
          />
        ))}
        <g fill="currentColor">
          {Array.from({ length: 8 }, (_, i) => (
            <rect key={i} width={cell} height={cell} opacity={0} />
          ))}
        </g>
      </svg>
    </div>
  )
}
