import { useLayoutEffect, useRef } from 'react'
import './cosmos.css'

type Sky = 'orbita' | 'aurora' | 'ocaso' | 'vacio'

// Each ramp runs from shadow to light. The planet and rings share a palette.
const skies = {
  orbita: {
    haze: [0x0b0e21, 0x0d1026, 0x11142e, 0x171938, 0x1d1b44, 0x282054, 0x332767, 0x403380, 0x554196],
    ice: [0x0b0e21, 0x0d1026, 0x101530, 0x111c3c, 0x15244d, 0x182d5c, 0x1c3770, 0x244485, 0x35519d],
    rock: [
      0x201c48, 0x332461, 0x46327d, 0x58419c, 0x7056bb, 0x8664d4, 0xa680ea, 0xb69af8, 0xd7baff, 0xf7e4ff,
    ],
    tilt: -0.34,
  },
  aurora: {
    haze: [0x071421, 0x091929, 0x0b1f30, 0x0b2637, 0x0b3140, 0x0c404d, 0x10565b, 0x126c68, 0x228d7e],
    ice: [0x071421, 0x091929, 0x0c1c36, 0x112242, 0x152654, 0x1a326c, 0x243b80, 0x32469b, 0x494bb2],
    rock: [
      0x10294b, 0x153961, 0x174a70, 0x196285, 0x1c7d91, 0x2d98a3, 0x49bdbc, 0x7adac3, 0xb7f3d9, 0xf6ffdb,
    ],
    tilt: 0.28,
  },
  ocaso: {
    haze: [0x180f21, 0x1b1126, 0x23152d, 0x321932, 0x431d37, 0x582339, 0x6a2f40, 0x803c42, 0x9a5145],
    ice: [0x180f21, 0x1b1126, 0x211532, 0x2e1a3e, 0x3c204a, 0x4c2659, 0x5d2f62, 0x6b376e, 0x814881],
    rock: [
      0x361b41, 0x55214a, 0x752f50, 0x994259, 0xb75157, 0xd96954, 0xed8959, 0xffaf65, 0xffd88f, 0xfff0cc,
    ],
    tilt: -0.45,
  },
  vacio: {
    haze: [0x090d19, 0x0a0e1b, 0x0b101e, 0x0c1222, 0x0d1426, 0x0e1529, 0x0f172b, 0x101a30, 0x121c32],
    ice: [0x090d19, 0x0a0e1b, 0x0b101e, 0x0c1222, 0x0e1327, 0x10142b, 0x13182e, 0x151934, 0x181c38],
    rock: [
      0x182244, 0x202c50, 0x263460, 0x314872, 0x426198, 0x5874a2, 0x7394bc, 0x96a7bf, 0xb8c6df, 0xdde8fa,
    ],
    tilt: 0,
  },
}

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const field = Float32Array.from({ length: 256 * 256 }, randomSource(52783))
function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y)
  const p = (i & 255) + (j & 255) * 256
  const dx = x - i,
    dy = y - j
  const u = dx * dx * (3 - 2 * dx),
    v = dy * dy * (3 - 2 * dy)
  const a = field[p] * (1 - u) + field[(p + 1) & 65535] * u
  const b = field[(p + 256) & 65535] * (1 - u) + field[(p + 257) & 65535] * u
  return a * (1 - v) + b * v
}

function mix(a: number, b: number, amount: number) {
  const t = Math.min(1, Math.max(0, amount))
  const r = Math.round((a >> 16) * (1 - t) + (b >> 16) * t)
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t)
  const blue = Math.round((a & 255) * (1 - t) + (b & 255) * t)
  return (r << 16) | (g << 8) | blue
}

function renderSky(ctx: CanvasRenderingContext2D, w: number, h: number, sky: Sky) {
  const { haze, ice, rock, tilt } = skies[sky]
  const rng = randomSource(917)
  const frame = ctx.createImageData(w, h)
  const data = frame.data
  function pixel(x: number, y: number, color: number, alpha = 1) {
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const i = (y * w + x) * 4
    data[i] = (color >> 16) * alpha + data[i] * (1 - alpha)
    data[i + 1] = ((color >> 8) & 255) * alpha + data[i + 1] * (1 - alpha)
    data[i + 2] = (color & 255) * alpha + data[i + 2] * (1 - alpha)
    data[i + 3] = 255
  }

  // Two drifting banks of colour with a dark channel behind the station.
  const scale = 7 / Math.max(w, h)
  const offset = sky === 'ocaso' ? 43 : sky === 'aurora' ? 78 : 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x * scale + offset,
        v = y * scale
      const warp = noise(u + 13, v * 1.65) - 0.5
      const ridge = y / h - (sky === 'aurora' ? 0.82 - x / w : 0.12 + (x / w) * 0.78)
      const d = Math.abs(ridge + warp * 0.49 + (noise(u * 4, v * 5) - 0.5) * 0.13)
      const a = u + warp * 0.92,
        b = v - u * 0.38 + warp * 0.62
      const grain = field[(x & 255) + (y & 255) * 256]
      const clouds =
        noise(a * 2, b * 3) * 2.8 +
        noise(a * 5, b * 9) * 1.5 +
        noise(a * 14, b * 20) * 0.97 +
        noise(a * 32, b * 40) * 0.72 +
        grain * 0.6
      const bank = Math.max(0, 1 - d * 2.65)
      const density = Math.max(
        0,
        Math.min(8, Math.floor(0.9 + (clouds - 2.9) * (0.56 + bank) + bank * bank * 3.75)),
      )
      const hue = noise(u * 0.75 + 5, v * 0.85 + 9) * 1.85 - 0.4
      pixel(x, y, mix(haze[density], ice[density], hue))
    }
  }

  function star(x: number, y: number, size: number, color: number, power: number) {
    if (size > 1) {
      for (let i = 1; i < size + 1; i++) {
        const opacity = power * (1 - i / (size + 0.5)) * 0.95
        pixel(x, y - i, color, opacity)
        pixel(x, y + i, color, opacity)
        if (i < size) {
          pixel(x - i, y, color, opacity)
          pixel(x + i, y, color, opacity)
        }
      }
    }
    pixel(x, y, size > 1 ? 0xfff8ff : color, power)
  }
  const quiet = sky === 'vacio'
  const colors = [rock[7], rock[8], 0x91bcff, 0xe9ebff, 0xffd794]
  for (let n = 0; n < (w * h) / (quiet ? 610 : 340); n++) {
    const x = Math.floor(rng() * w),
      y = Math.floor(rng() * h)
    const color = colors[Math.floor(rng() * colors.length)]
    const size = rng() < 0.022 ? (rng() < 0.35 ? 3 : 2) : 1
    const power = size > 1 ? 0.93 : 0.15 + rng() ** 3 * 0.75
    star(x, y, size, color, quiet ? power * 0.58 : power)
    if (!quiet && rng() < 0.05) {
      for (let i = 0; i < 8; i++) {
        pixel(
          x + Math.round((rng() - rng()) * 14),
          y + Math.round((rng() - rng()) * 11),
          color,
          0.1 + rng() * 0.38,
        )
      }
    }
  }

  function moon(cx: number, cy: number, radius: number) {
    const r = Math.round(radius)
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = (x * x + y * y) / (radius * radius)
        if (d > 1) continue
        const light = (x * 0.46 - y * 0.7) / radius + Math.sqrt(1 - d) * 0.2
        const shade = Math.min(8, Math.max(0, Math.floor(light * 5 + noise(x * 0.6, y * 0.6) * 2 + 1)))
        pixel(Math.round(cx) + x, Math.round(cy) + y, rock[shade])
      }
    }
  }

  if (!quiet) {
    const radius = Math.max(10, Math.min(w * 0.052, h * 0.115))
    const cx = Math.round(w * 0.83),
      cy = Math.round(h * 0.17)
    const bound = Math.ceil(1.97 * radius)
    const c = Math.cos(tilt),
      s = Math.sin(tilt)
    for (let y = -bound; y <= bound; y++) {
      for (let x = -bound; x <= bound; x++) {
        const u = (x * c + y * s) / radius,
          v = (y * c - x * s) / radius
        const d = Math.sqrt(u * u + v * v)
        const ring = Math.sqrt(u * u + v * v * 17)
        const checker = ((x + y) & 1) * 0.25
        if (d <= 1) {
          const z = Math.sqrt(1 - d * d)
          const lat = v - z * 0.24 + (noise(u * 3, v * 7) - 0.5) * 0.04
          const band = noise(lat * 9, 9) * 1.55 + noise(lat * 27, 4) * 1.45 + noise(lat * 59, u * 2) * 0.68
          const light = u * 0.51 - v * 0.66 + z * 0.44
          const shadow = v > 0 && ring > 1.51 && ring < 1.91 ? 1.35 : 0
          let tone = Math.floor(1.22 + light * 5 + band + checker - shadow)
          if (d > 0.94) tone += light > 0.33 ? 2 : 1
          if (d > 0.97) tone = light > 0.04 ? 9 : 3
          pixel(cx + x, cy + y, rock[Math.min(9, Math.max(0, tone))])
        } else if (d < 1.85) {
          pixel(cx + x, cy + y, rock[6], (1.85 - d) ** 3 * 0.26)
        }
        // The near arc crosses the globe. The far arc disappears behind it.
        if ((v >= 0 || d > 1) && ring >= 1.22 && ring < 1.9) {
          const stripe = Math.floor((ring - 1.22) * 25)
          const value = [4, 0, 3, 4, 6, 7, 8, 8, 9, 7, 8, 6, 0, 0, 6, 5, 0][stripe]
          if (value) {
            const shade = Math.max(1, value - (v < 0 ? 2 : 0) - (u < -0.7 && v < 0.1 ? 2 : 0))
            pixel(cx + x, cy + y, rock[shade], 0.94)
          }
        }
      }
    }
    moon(cx - radius * 2.07, cy - radius * 0.48, radius * 0.16)
    moon(w * 0.087, h * 0.685, radius * 0.28)
    moon(w * 0.116, h * 0.645, radius * 0.095)
    moon(w * 0.931, h * 0.79, radius * 0.11)
  }
  ctx.putImageData(frame, 0, 0)
}

export default function Cosmos({ sky }: { sky: Sky }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const node = canvas.current
    const ctx = node?.getContext('2d', { alpha: false })
    if (!node || !ctx) return
    let pending = 0
    let drawn = false
    const draw = () => {
      const { clientWidth: width, clientHeight: height } = node
      if (!width || !height) return
      // Bound the pixel count independently of monitor DPI and the zoom in the room.
      const pitch = Math.max(1, Math.max(width, height) / 800)
      const w = Math.round(width / pitch),
        h = Math.round(height / pitch)
      if (drawn && node.width === w && node.height === h) return
      node.width = w
      node.height = h
      renderSky(ctx, w, h, sky)
      drawn = true
    }
    draw()
    const observer = new ResizeObserver(() => {
      window.clearTimeout(pending)
      pending = window.setTimeout(draw, 100)
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      window.clearTimeout(pending)
    }
  }, [sky])

  return (
    <div className="cosmos" aria-hidden="true">
      <canvas ref={canvas} />
      {sky !== 'vacio' && (
        <>
          <i />
          <i />
          <i />
          <i />
        </>
      )}
    </div>
  )
}
