// Icônes SVG dessinées à la main (viewBox 24×24), sans asset externe : `fill` = formes pleines (couleur du texte,
// trous en « evenodd »), `stroke` = traits arrondis. Remplaçables telles quelles par de vraies icônes plus tard.
export interface IconShape {
  fill?: readonly string[]
  stroke?: readonly string[]
  // Disque plein supplémentaire (cx, cy, r), pour les orbes et les pièces.
  discs?: readonly (readonly [number, number, number])[]
}

export const ICONS = {
  swords: {
    fill: ['M3.3 3.3 6.9 4.4 15.6 13.1 13.1 15.6 4.4 6.9z', 'M10.9 17.9 17.9 10.9 19.2 12.2 12.2 19.2z', 'M15.0 16.4 16.4 15.0 19.5 18.1 18.1 19.5z', 'M20.7 3.3 19.6 6.9 10.9 15.6 8.4 13.1 17.1 4.4z', 'M6.1 10.9 13.1 17.9 11.8 19.2 4.8 12.2z', 'M7.6 15.0 9.0 16.4 5.9 19.5 4.5 18.1z'],
    discs: [[19.8, 19.8, 1.5], [4.2, 19.8, 1.5]],
  },
  castle: {
    fill: [
      'M3 21V7h2v2h2V7h2v4h6V7h2v2h2V7h2v14zM10.5 21v-4a1.5 1.5 0 0 1 3 0v4z',
    ],
  },
  shield: {
    fill: ['M12 2.5 20 5.5v6.2c0 4.6-3.2 7.9-8 9.8-4.8-1.9-8-5.2-8-9.8V5.5zM12 6.3v12.1c2.7-1.4 4.4-3.5 4.4-6.7V7.6z'],
  },
  hero: {
    fill: ['M4.5 21V11.5a7.5 7.5 0 0 1 15 0V21h-4.2v-3.6H8.7V21zM7.4 10.6h9.2v2.8H7.4z', 'M11 1.8h2V5h-2z'],
  },
  scroll: {
    fill: ['M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 7.4h8v1.8H8zM8 11.1h8v1.8H8zM8 14.8h5v1.8H8z'],
  },
  play: {
    fill: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM10 7.6 16.4 12 10 16.4z'],
  },
  trophy: {
    fill: ['M7 3h10v5.5a5 5 0 0 1-10 0z', 'M10.6 13.2h2.8v3.3h-2.8z', 'M8 18h8v2.6H8z'],
    stroke: ['M7 5H4.2v2.3A3 3 0 0 0 7 10.3', 'M17 5h2.8v2.3A3 3 0 0 1 17 10.3'],
  },
  coin: {
    fill: ['M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM12 5.6a6.4 6.4 0 1 1 0 12.8 6.4 6.4 0 0 1 0-12.8z', 'M10.6 8.6h2.8v6.8h-2.8z'],
  },
  back: { stroke: ['M15 5l-7 7 7 7'] },
  refresh: { stroke: ['M20 12a8 8 0 1 1-2.6-5.9', 'M20 4v5h-5'] },
  logout: { stroke: ['M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4', 'M15 8l4 4-4 4', 'M19 12H9'] },
  heart: { fill: ['M12 20.5s-7.5-4.6-7.5-10.6a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 6-7.5 10.6-7.5 10.6z'] },
  bolt: { fill: ['M13.5 2 5 13.5h6L10 22l9-12h-6.2z'] },
  user: { fill: ['M4 21a8 8 0 0 1 16 0z'], discs: [[12, 8, 4.2]] },
  lock: { fill: ['M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z'], stroke: ['M8 11V8a4 4 0 0 1 8 0v3'] },
  check: { stroke: ['M5 12.5l4.5 4.5L19 7.5'] },
  alert: { fill: ['M12 3 22 20H2zM11 9h2v5.5h-2zM11 16h2v2h-2z'] },
  hourglass: { fill: ['M6 3h12v3.5l-4.6 5.5 4.6 5.5V21H6v-3.5l4.6-5.5L6 6.5z'] },
  cross: { stroke: ['M6 6l12 12', 'M18 6 6 18'] },
  sword: {
    stroke: ['M5 19 17 7', 'M6.4 12.8l4.8 4.8', 'M17 7l2.4-2.4 .4 3.2z'],
    discs: [[4.6, 19.4, 1.6]],
  },
  bow: { stroke: ['M7 3.5c8.5 2 12 7 12 8.5s-3.5 6.5-12 8.5', 'M7 3.5v17', 'M4 12h14.5', 'M15.5 9l3 3-3 3'] },
  staff: { stroke: ['M5 19.5 15 9.5'], discs: [[17, 7.2, 3.4], [6.3, 5, 1.1], [20, 13, 1.1]] },
  sparkle: { fill: ['M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z'] },
} as const satisfies Record<string, IconShape>

export type IconName = keyof typeof ICONS
