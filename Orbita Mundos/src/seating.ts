import { skin, type Design } from './model.ts'

export type Seat = { x: number; y: number; width: number; walk: number }
// Each floor has its own outline. Rows follow its perspective and the usable
// central area, leaving room along the rim for the integrated landscape.
const floors = [
  // far, near, half width, roundness, curve, stagger
  [48, 77, 30, 0.39, 3, 0],
  [48, 77, 32, 0.44, -2, 1],
  [36, 74, 34, 0.29, 2, 2],
  [38, 74, 33, 0.38, -3, -1],
  [40, 76, 37, 0.06, 0, 1.5],
  [38, 73, 35, 0.23, 4, -1],
  [39, 72, 33, 0.24, -3, 0],
  [40, 73, 34, 0.25, 4, 1],
  [30, 74, 36, 0.24, 3, 2],
  [33, 71, 35, 0.26, -4, -1],
  [33, 73, 34, 0.34, 4, -2],
  [36, 70, 34, 0.12, 0, 1],
  [43, 76, 33, 0.38, 4, 0],
  [31, 70, 35, 0.29, -2, 2],
  [34, 72, 33, 0.32, 3, -2],
  [30, 71, 34, 0.27, -3, 2],
  [44, 76, 31, 0.64, 2, 4],
  [44, 76, 31, 0.64, 2, 4],
  [36, 73, 36, 0.4, 3, -2],
  [39, 76, 32, 0.32, -1, 1],
]
const patterns = [
  [1],
  [2],
  [3],
  [2, 2],
  [2, 3],
  [3, 3],
  [2, 3, 2],
  [3, 2, 3],
  [3, 3, 3],
  [3, 4, 3],
  [3, 5, 3],
  [4, 4, 4],
  [4, 5, 4],
  [3, 4, 4, 3],
  [3, 4, 5, 3],
  [3, 5, 5, 3],
]
export function seating(d: Design): Seat[] {
  const n = d.agents.length,
    id = skin(d)
  const [far, near, radius, curve, bow, shift] = floors[id]
  let rows = patterns[n - 1]
  if (n === 6 && [3, 6, 8, 11, 15, 16].includes(d.sky)) rows = [2, 2, 2]
  if (n === 6 && d.base >= 14) rows = [2, 2, 2]
  if (n === 5 && id % 2) rows = [3, 2]
  if (n === 16 && [4, 5, 7, 11].includes(id)) rows = [4, 4, 4, 4]
  const list: Seat[] = []
  const span = near - far
  const width = Math.min(
    n <= 3 ? 17 : n <= 6 ? 14.4 : n <= 9 ? 11.2 : n <= 13 ? 9.8 : 8.2,
    rows.length === 4 ? span / 4.95 : rows.length === 3 ? span / 3.42 : span / 2.5,
  )
  const rowSpan = rows.length === 1 ? 0 : Math.min(span, rows.length === 2 ? span * 0.88 : span)
  rows.forEach((cols, r) => {
    const v = rows.length === 1 ? 0 : (r / (rows.length - 1)) * 2 - 1
    const middle = (far + near) / 2
    const y = middle + (v * rowSpan) / 2
    const available = radius * (1 - curve * v * v * 0.74)
    const gap =
      n === 6 && rows.length === 3
        ? r === 1
          ? Math.min(radius * 1.78, 59)
          : d.base >= 14
            ? 22
            : 30
        : cols === 1
          ? 0
          : Math.min((available * 2) / (cols - 1), cols === 2 ? 38 : cols === 3 ? 25 : cols === 4 ? 18 : 14)
    for (let c = 0; c < cols; c++) {
      const u = cols === 1 ? 0 : (2 * c) / (cols - 1) - 1
      const x = 50 + (c - (cols - 1) / 2) * gap + shift * v
      const depth =
        rows.length <= 2 ? bow * (u * u - 0.46) : rows.length === 3 ? bow * 0.35 * (u * u - 0.5) : 0
      const walk = (x <= 50 ? 1 : -1) * Math.min(10, cols === 1 ? 8 : gap * 0.47)
      list.push({ x, y: y + depth, width, walk })
    }
  })
  return list
}
