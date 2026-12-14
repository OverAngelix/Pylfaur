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
  pause: {
    fill: ['M6.5 4.5h4v15h-4z', 'M13.5 4.5h4v15h-4z'],
  },
  trophy: {
    fill: ['M7 3h10v5.5a5 5 0 0 1-10 0z', 'M10.6 13.2h2.8v3.3h-2.8z', 'M8 18h8v2.6H8z'],
    stroke: ['M7 5H4.2v2.3A3 3 0 0 0 7 10.3', 'M17 5h2.8v2.3A3 3 0 0 1 17 10.3'],
  },
  coin: {
    fill: ['M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM12 5.6a6.4 6.4 0 1 1 0 12.8 6.4 6.4 0 0 1 0-12.8z', 'M10.6 8.6h2.8v6.8h-2.8z'],
  },
  anvil: { fill: ['M3 6h13.5a3.5 3.5 0 0 1-3.5 4.5h-1.2l1.4 3.5H17v3.5H7V14h2.2l1.4-3.5H9A6 6 0 0 1 3 6z', 'M5 19.5h14V21H5z'] },
  materials: { fill: ['M3 15h8v5H3z', 'M13 15h8v5h-8z', 'M8 9h8v5H8z', 'M10.5 3.5h3V8h-3z'] },
  arrowUp: { stroke: ['M12 20V5', 'M6 11l6-6 6 6'] },
  sound: { fill: ['M4 9h4l5-4.5v15L8 15H4z'], stroke: ['M16 8.8a4.5 4.5 0 0 1 0 6.4', 'M18.8 6a8.5 8.5 0 0 1 0 12'] },
  mute: { fill: ['M4 9h4l5-4.5v15L8 15H4z'], stroke: ['M16 9.5l5 5', 'M21 9.5l-5 5'] },
  help: { stroke: ['M8.5 9a3.5 3.5 0 1 1 5.2 3.1c-1.1.6-1.7 1.3-1.7 2.6'], discs: [[12, 19, 1.6]] },
  music: { stroke: ['M9 17.5V5l10-2v12.5'], discs: [[6.5, 17.5, 2.8], [16.5, 15.5, 2.8]] },
  vibrate: { fill: ['M9 4h6a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z'], stroke: ['M5 8.5v7', 'M2.5 10.5v3', 'M19 8.5v7', 'M21.5 10.5v3'] },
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
  gear: {
    fill: ['M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z'],
    stroke: ['M12 2.8v2.7', 'M12 18.5v2.7', 'M2.8 12h2.7', 'M18.5 12h2.7', 'M7.3 7.3 5.5 5.5', 'M16.7 7.3l1.8-1.8', 'M7.3 16.7l-1.8 1.8', 'M16.7 16.7l1.8 1.8'],
  },
  // Éditeur de château : outils, pièges, gardiens et actions.
  room: { stroke: ['M4 4h16v16H4z', 'M4 12h6', 'M14 12h6', 'M12 12v8'] },
  wall: { stroke: ['M3 5h18v14H3z', 'M3 9.7h18', 'M3 14.3h18', 'M9 5v4.7', 'M15 9.7v4.6', 'M9 14.3V19'] },
  barricade: { stroke: ['M5 3v18', 'M19 3v18', 'M5 8h14', 'M5 15h14', 'M7 8l10 7'] },
  chest: { fill: ['M3 10V8a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v2z', 'M3 11.5h18V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM11 13.5h2v3.2h-2z'] },
  eraser: { fill: ['M3.5 15.5 13 6a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8l-7.5 7.5h-3z'], stroke: ['M12 20.5h8.5'] },
  spikes: { fill: ['M3 20l3-10 3 10zM9 20l3-10 3 10zM15 20l3-10 3 10z'] },
  web: {
    stroke: ['M12 3v18', 'M3 12h18', 'M5.6 5.6l12.8 12.8', 'M18.4 5.6 5.6 18.4', 'M12 7.5l3.2 1.3 1.3 3.2-1.3 3.2L12 16.5l-3.2-1.3-1.3-3.2 1.3-3.2z'],
  },
  gate: {
    fill: ['M3.7 18h2.6L5 21zM8.7 18h2.6L10 21zM13.7 18h2.6L15 21zM18.7 18h2.6L20 21z'],
    stroke: ['M5 3v15', 'M10 3v15', 'M15 3v15', 'M20 3v15', 'M3 8h18', 'M3 13h18'],
  },
  'blade-h': {
    fill: ['M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z'],
    stroke: ['M3 12h3', 'M18 12h3', 'M5.5 9.5 3 12l2.5 2.5', 'M18.5 9.5 21 12l-2.5 2.5'],
  },
  'blade-v': {
    fill: ['M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z'],
    stroke: ['M12 3v3', 'M12 18v3', 'M9.5 5.5 12 3l2.5 2.5', 'M9.5 18.5 12 21l2.5-2.5'],
  },
  mine: {
    stroke: ['M12 3.5v4', 'M5.2 7.2l2.6 2.6', 'M18.8 7.2l-2.6 2.6', 'M2.5 14H5', 'M19 14h2.5'],
    discs: [[12, 14.5, 6.2]],
  },
  crown: { fill: ['M3 18.5V8l4.5 4.2L12 5l4.5 7.2L21 8v10.5z', 'M3 20h18v1.8H3z'] },
  undo: { stroke: ['M8 6 3 11l5 5', 'M3 11h10a5 5 0 0 1 0 10H9'] },
  redo: { stroke: ['M16 6l5 5-5 5', 'M21 11H11a5 5 0 0 0 0 10h4'] },
  hand: {
    stroke: [
      'M8 12V5.5a1.5 1.5 0 0 1 3 0V11', 'M11 10V4.5a1.5 1.5 0 0 1 3 0V11', 'M14 10.5V6a1.5 1.5 0 0 1 3 0v6',
      'M17 12V9.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1.5a6 6 0 0 1-5-2.7L4 14.5a1.5 1.5 0 0 1 2.4-1.8L8 14.5',
    ],
  },
  fit: { stroke: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5'], discs: [[12, 12, 2.2]] },
  trash: { fill: ['M6 8h12l-1 12a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z'], stroke: ['M4 6h16', 'M9 6V4h6v2'] },
  chevron: { stroke: ['M6 9l6 6 6-6'] },
  sparkle: { fill: ['M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z'] },
  // Compétences des héros.
  whirl: { stroke: ['M5 12a7 7 0 0 1 7-7h3', 'M13 2l3 3-3 3', 'M19 12a7 7 0 0 1-7 7H9', 'M11 22l-3-3 3-3'] },
  dash: { stroke: ['M10 12h11', 'M16 6.5l5.5 5.5-5.5 5.5', 'M3 7.5h5', 'M3 16.5h5'] },
  roll: { stroke: ['M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0z', 'M2 8.5h3', 'M1 12.5h3.5', 'M2 16.5h3'], discs: [[12, 12, 1.6]] },
  volley: { stroke: ['M6 20V6', 'M3.5 8.5 6 6l2.5 2.5', 'M12 21V4', 'M9.5 6.5 12 4l2.5 2.5', 'M18 20V6', 'M15.5 8.5 18 6l2.5 2.5'] },
  disarm: { fill: ['M3 20l3-9 3 9zM9 20l3-9 3 9zM15 20l3-9 3 9z'], stroke: ['M4 4l16 16'] },
  flame: {
    fill: ['M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4.5 3-7 .7 1.5 1.2 2 2 2.5C11 7 11 4 12 2zM12 21a3 3 0 0 0 3-3c0-1.6-1.4-2.4-3-4.5-1.6 2.1-3 2.9-3 4.5a3 3 0 0 0 3 3z'],
  },
  barrier: { fill: ['M12 7l1.2 3.8L17 12l-3.8 1.2L12 17l-1.2-3.8L7 12l3.8-1.2z'], stroke: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z'] },
} as const satisfies Record<string, IconShape>

export type IconName = keyof typeof ICONS
