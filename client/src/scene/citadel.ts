import { BufferGeometry, Float32BufferAttribute } from 'three'

type Point = [number, number, number]
type Tint = [number, number, number]

// Une seule géométrie pour la maçonnerie, les falaises et le pont. Les teintes sont en sRGB,
// comme dans le ciel peint. L'attribut wind mesure la distance au mât sur le tissu.
class Masonry {
  positions: number[] = []
  colors: number[] = []
  wind: number[] = []
  private seed = 4096

  random(): number {
    this.seed = (1664525 * this.seed + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  triangle(a: Point, b: Point, c: Point, color: Tint): void {
    this.positions.push(...a, ...b, ...c)
    this.colors.push(...color, ...color, ...color)
    this.wind.push(0, 0, 0)
  }

  face(a: Point, b: Point, c: Point, d: Point, color: Tint): void {
    this.triangle(a, b, c, color)
    this.triangle(a, c, d, color)
  }

  block(x: number, y: number, z: number, width: number, height: number, depth: number, tint: Tint = stone, taper = 1): void {
    const ring = (u: number, v: number): Point[] => [
      [x - width * u, v, z + depth * u],
      [x + width * u, v, z + depth * u],
      [x + width * u, v, z - depth * u],
      [x - width * u, v, z - depth * u],
    ]
    const bottom = ring(0.5, y)
    const top = ring(0.5 * taper, y + height)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(bottom[i]!, bottom[j]!, top[j]!, top[i]!, tint)
    }
    this.face(top[0]!, top[1]!, top[2]!, top[3]!, tint)
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('tint', new Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('wind', new Float32BufferAttribute(this.wind, 1))
    geometry.computeVertexNormals()
    return geometry
  }
}

const stone: Tint = [0.19, 0.17, 0.22]
const slate: Tint = [0.095, 0.094, 0.145]
const trim: Tint = [0.26, 0.22, 0.25]
const fire: Tint = [1, 0.12, 0.025]
const seam: Tint = [0.87, 0.04, 0.02]

function flag(m: Masonry, x: number, y: number, z: number, size: number): void {
  m.block(x, y, z, 0.08, 3.8 * size, 0.08, slate)
  m.block(x, y + 3.8 * size, z, 0.18, 0.5, 0.18, trim, 0)
  // Les sommets partagent le même déplacement entre bandes, y compris au niveau de la fourche.
  for (let i = 0; i < 24; i++) {
    for (let k = 0; k < 2; k++) {
      const point = (index: number, row: number): Point => {
        const u = index / 24
        const reach = 6 * size * u - (row === 1 ? 0.9 * size * u ** 6 : 0)
        return [x - reach, y + size * (3.52 - row * 0.55 - u * 0.7), z + reach * 0.06]
      }
      const a = point(i, k),
        b = point(i + 1, k),
        c = point(i + 1, k + 1),
        d = point(i, k + 1)
      const red: Tint = k ? [0.58, 0.026, 0.072] : [0.74, 0.04, 0.08]
      const start = m.wind.length
      m.triangle(a, b, c, red)
      m.triangle(a, c, d, red)
      for (let j = start; j < m.wind.length; j++) m.wind[j] = x - m.positions[3 * j]!
    }
  }
}

function tower(m: Masonry, x: number, z: number, w: number, h: number, peak: number): void {
  const front = z + w / 2
  m.block(x, -4, z, w, h + 4, w)
  for (const side of [-1, 1]) {
    m.block(x + side * w * 0.46, -3, front, w * 0.17, h + 3, 0.46, slate, 0.62)
    m.block(x + side * w * 0.46, -3, front + 0.24, 0.085, h + 3, 0.07, trim)
  }
  for (let y = h - 3.4; y > 0.7; y -= 3.7) {
    for (let i = -1; i <= 1; i++) {
      const cx = x + w * i * 0.22
      m.block(cx, y - 0.16, front, w * 0.125, 2.1, 0.09, slate)
      if (m.random() > 0.32 || i === 0) {
        m.block(cx, y, front + 0.06, w * 0.055, 1.56, 0.04, fire)
        m.block(cx, y + 1.56, front + 0.06, w * 0.055, 0.28, 0.04, fire, 0)
      }
    }
    m.block(x, y - 0.59, z, w * 1.04, 0.18, w * 1.05, slate)
  }
  m.block(x, h - 0.63, z, w * 1.1, 0.56, w * 1.1, slate)
  m.block(x, h - 0.38, z, w * 1.11, 0.07, w * 1.11, peak ? seam : trim)
  if (peak) {
    m.block(x, h - 0.08, z, w * 1.09, peak, w * 1.09, slate, 0.015)
    for (const side of [-1, 1]) {
      m.block(x + side * w * 0.45, h - 0.18, front, 0.38, peak * 0.38, 0.44, stone, 0)
    }
    m.block(x, h + peak - 0.15, z, 0.075, 0.94, 0.075, trim, 0)
  } else {
    for (let i = -1; i <= 1; i++) m.block(x + i * w * 0.4, h - 0.1, front, 0.22 * w, 0.78, 0.5, stone)
  }
}

function gate(m: Masonry): void {
  m.block(0, -4, -1.7, 7.6, 14, 3.4)
  for (const sign of [-1, 1]) {
    m.block(sign * 3.35, -4, 0.18, 0.72, 14.4, 1.1, slate, 0.85)
    m.block(sign * 3.35, 7, 0.6, 0.36, 3.6, 0.38, trim)
    m.block(sign * 3.35, 7.25, 0.84, 0.105, 3, 0.1, seam)
    m.block(sign * 3.35, 10.6, 0.59, 0.65, 1.8, 0.75, slate, 0)
  }
  m.block(0, 9.5, 0, 6.6, 0.38, 0.7, slate)
  for (let i = -2; i <= 2; i++) m.block(i * 1.29, 9.82, 0, 0.78, 0.84, 0.74)
  // Archivoltes en ogive, du contour extérieur au foyer.
  function arch(w: number, z: number, color: Tint): void {
    const apex: Point = [0, 4.35 + w, z]
    m.face([-w, -0.1, z], [w, -0.1, z], [w, 3.95, z], [-w, 3.95, z], color)
    for (const side of [-1, 1]) {
      m.triangle([side * w, 3.95, z], [side * w * 0.76, 4.37 + w * 0.37, z], apex, color)
      m.triangle([side * w, 3.95, z], apex, [0, 3.95, z], color)
    }
  }
  arch(2.42, 0.03, slate)
  arch(2.22, 0.06, trim)
  arch(2.13, 0.09, slate)
  arch(1.86, 0.12, seam)
  arch(1.81, 0.15, slate)
  arch(1.53, 0.18, fire)
  for (let i = 0; i < 4; i++) {
    const corner = (j: number, radius: number): Point => [Math.cos((j * Math.PI) / 2) * radius, 8.05 + Math.sin((j * Math.PI) / 2) * radius * 1.14, 0.24]
    m.face(corner(i, 1.1), corner(i + 1, 1.1), corner(i + 1, 0.78), corner(i, 0.78), seam)
  }
}

function bridge(m: Masonry): void {
  const point = (s: number, y: number, side: number): Point => [-0.57 * s + side, y - 0.055 * s, s + 0.2]
  for (let span = 0; span < 6; span++) {
    const start = span * 5.8
    for (const sign of [-1, 1]) {
      const edge = (s: number, y: number) => point(s, y, sign * 1.57)
      for (let i = 0; i < 12; i++) {
        const s = start + (i * 5.8) / 12,
          t = start + ((i + 1) * 5.8) / 12
        const arch = (j: number) => -4.6 + 3.5 * Math.sqrt(1 - (j / 6 - 1) ** 2)
        m.face(edge(s, 0), edge(t, 0), edge(t, arch(i + 1) + 0.14), edge(s, arch(i) + 0.14), slate)
        m.face(edge(s, arch(i)), edge(t, arch(i + 1)), point(t, arch(i + 1), 0), point(s, arch(i), 0), slate)
        m.face(edge(s, arch(i)), edge(t, arch(i + 1)), edge(t, arch(i + 1) + 0.14), edge(s, arch(i) + 0.14), trim)
      }
      const [x, y, z] = edge(start, 0)
      m.block(x, y - 16, z, 0.56, 16.75, 0.65, slate, 0.7)
      m.block(x, y + 0.69, z, 0.61, 0.14, 0.67, trim)
      m.block(x, y + 0.82, z, 0.3, 0.16, 0.34, fire)
      for (let i = 0; i < 5; i++) {
        const s = start + i * 1.16
        m.face(edge(s, 0), edge(s + 1.12, 0), edge(s + 1.12, 0.24), edge(s, 0.24), slate)
        m.face(edge(s, 0.24), edge(s + 1.12, 0.24), point(s + 1.12, 0.24, sign * 1.34), point(s, 0.24, sign * 1.34), trim)
      }
    }
    m.face(point(start, 0, -1.57), point(start, 0, 1.57), point(start + 5.8, 0, 1.57), point(start + 5.8, 0, -1.57), trim)
    const [x, y, z] = point(start, 0, 0)
    m.block(x, y - 17, z, 3.3, 13.2, 1.02, stone, 0.95)
  }
}

function cliffs(m: Masonry): void {
  for (let i = 0; i < 135; i++) {
    const x = m.random() * 46 - 23
    const z = m.random() * 13 - 9
    const y = Math.min(1.15, Math.abs(x) - 4) - Math.abs(x) * 0.25 - Math.max(0, z) * 0.84 + m.random() * 3
    const size = 1.8 + 4.2 * m.random()
    const peak: Point = [x, y + 0.8, z]
    const base: Point[] = []
    const ridge: Point[] = []
    for (let k = 0; k < 6; k++) {
      const angle = (k * Math.PI) / 3
      ridge.push([x + size * 0.7 * Math.cos(angle), y - 1 - m.random() * 4, z + size * 0.62 * Math.sin(angle)])
      base.push([x + size * (Math.cos(angle) + Math.sign(x) * 0.73), y - 11 - m.random() * 6, z + size * (Math.sin(angle) + 1)])
    }
    for (let k = 0; k < 6; k++) {
      const j = (k + 1) % 6
      m.triangle(peak, ridge[k]!, ridge[j]!, slate)
      m.face(ridge[k]!, ridge[j]!, base[j]!, base[k]!, i % 3 ? slate : stone)
    }
  }
}

export function buildCitadel(): BufferGeometry {
  const m = new Masonry()
  tower(m, 1, -12, 5.6, 18.55, 9.6)
  tower(m, -2.8, -11, 2.85, 17.4, 8.65)
  tower(m, 4.3, -10, 2.95, 15.2, 7.9)
  tower(m, -6.5, -12, 3.15, 13, 7.35)
  tower(m, 7.8, -11, 2.7, 13.6, 6.6)
  tower(m, -0.55, -6, 4.2, 13, 5.4)
  for (const sign of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const x = sign * (5.6 + k * 4.3),
        z = -3.2 - k * 1.9
      const h = 9.4 - k * 1.35 + (sign > 0 ? 1 : 0)
      tower(m, x, z, 4.25, h, 0)
      if (k % 2 === (sign > 0 ? 1 : 0)) flag(m, x, h + 0.3, z, k === 0 ? 1.22 : 0.8)
      tower(m, x + sign * 1.75, z - 2.8, 2.18, h + 1.74, k % 2 ? 3.2 : 5.3)
    }
  }
  gate(m)
  cliffs(m)
  bridge(m)
  return m.build()
}
