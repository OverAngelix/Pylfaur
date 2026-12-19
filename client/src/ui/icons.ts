// Icônes SVG « citadelle » dessinées à la main (viewBox 24×24), sans asset externe : que des segments droits, angles vifs et coins
// coupés à 45°, comme les plaques de l'interface. `fill` = formes pleines (couleur du texte, trous en « evenodd »), `stroke` = traits, `soft` = formes pleines atténuées.
export interface IconShape {
  fill?: readonly string[]
  stroke?: readonly string[]
  // Formes pleines à demi-ton (même couleur, atténuée) : du relief pour les icônes qui doivent se reconnaître en petit (bois, pierre).
  soft?: readonly string[]
}
export const ICON_SOFT_OPACITY = 0.5

// Style du trait, commun aux trois rendus : `Icon.vue`, `icon-dom.ts` et les jetons de l'éditeur (`scene/tokens.ts`).
export const ICON_STROKE = { width: 2.2, linecap: 'butt', linejoin: 'miter' } as const

const n = (v: number) => Math.round(v * 10) / 10
// Il n'y a pas de cercle : un octogone le remplace, et un losange remplace le point.
const oct = (cx: number, cy: number, r: number) => {
  const k = r * 0.414
  return `M${n(cx - k)} ${n(cy - r)}H${n(cx + k)}L${n(cx + r)} ${n(cy - k)}V${n(cy + k)}L${n(cx + k)} ${n(cy + r)}H${n(cx - k)}L${n(cx - r)} ${n(cy + k)}V${n(cy - k)}z`
}
const dia = (cx: number, cy: number, r: number) => `M${n(cx)} ${n(cy - r)}L${n(cx + r)} ${n(cy)}L${n(cx)} ${n(cy + r)}L${n(cx - r)} ${n(cy)}z`

export const ICONS = {
  swords: {
    fill: [
      'M2.500 2.500H5.500L16.500 13.500l-3 3L2.500 5.500z', 'M21.500 2.500H18.500L7.500 13.500l3 3L21.500 5.500z',
      'M19 10.500l1.700 1.700-8 8-1.700-1.700z', 'M5 10.500L3.300 12.200l8 8 1.700-1.700z',
      'M15.500 17l1.500-1.500 3 3-1.500 1.500z', 'M8.500 17L7 15.500l-3 3L5.500 20z',
      dia(20, 20, 2.3), dia(4, 20, 2.3),
    ],
  },
  castle: { fill: ['M3 21V4h3v3h1.500V4h2v7h5V4h2v3H18V4h3v17zM10 21v-4.500l2-2.500 2 2.500V21z'] },
  shield: { fill: ['M12 2l8.500 3.500v7L12 22l-8.500-9.500v-7zM12 6.500v11l5-5.600V8.500z'] },
  hero: { fill: ['M4 22V9l4-4.500h8L20 9v13h-5v-4.500H9V22zM7 10.500v3h10v-3z', 'M10.500 1h3l-.500 3h-2z'] },
  scroll: { fill: ['M7 3h11l2 2v14l-2 2H6l-2-2V6zM8 7.500v2h8v-2zM8 11.200v2h8v-2zM8 14.900v2h5v-2z'] },
  play: { fill: [`${oct(12, 12, 10)}M10 7.500l7 4.500-7 4.500z`] },
  pause: { fill: ['M5.500 6L7 4.500h3.500V18L9 19.500H5.500z', 'M13.500 6L15 4.500h3.500V18L17 19.500h-3.500z'] },
  trophy: { fill: ['M7 3h10v7l-3.500 4h-3L7 10z', 'M10.500 13h3v5h-3z', 'M8 18h8l1.500 3.500h-11z'], stroke: ['M7 5H3.500v4L7 11.500', 'M17 5h3.500v4L17 11.500'] },
  coin: { fill: [`${oct(12, 12, 10)}${oct(12, 12, 6.8)}`, dia(12, 12, 4)] },
  anvil: { fill: ['M2.500 6h19L18 10.500h-3.500L16 14h1.500v3.500h-11V14H8l1.500-3.500H8z', 'M5 19h14v2.500H5z'] },
  // Une bûche couchée, vue de côté comme le rocher : dessus plein, flanc à demi-ton, bout cerné (le centre est à demi-ton).
  wood: {
    fill: [
      'M3.400 5.700H13.800L10.100 9.100V10.700H1V8.800L1.800 6.700z',
      'M14.400 5.700H19.600L23.300 9.400V14.600L19.600 18.300H14.400L10.700 14.600V9.400zM15.300 8H18.700L21 10.300V13.700L18.700 16H15.300L13 13.700V10.300z',
    ],
    soft: ['M1 11.700H10.100V14.900L13.800 18.300H3.400L1.800 17.300L1 15.200z', 'M15.800 9.100H18.200L19.900 10.800V13.200L18.200 14.900H15.800L14.100 13.200V10.800z'],
  },
  // Un rocher à trois faces : le dessus est plein, les flancs à demi-ton.
  stone: {
    fill: ['M9.800 5.200L16 5.700 20.800 11 12.600 12.200z'],
    soft: ['M2.300 19.500L4.200 11.300 9.200 5.700 11.700 12.200 9.800 19.500z', 'M12.800 13L21 11.800 21.700 19.500H10.700z'],
  },
  arrowUp: { fill: ['M12 3l8.500 8.500H15V21H9v-9.500H3.500z'] },
  sound: { fill: ['M3 9h4l6-5v16l-6-5H3z'], stroke: ['M16 9l2 3-2 3', 'M18.500 5.500l3 6.500-3 6.500'] },
  mute: { fill: ['M3 9h4l6-5v16l-6-5H3z'], stroke: ['M15.500 9l6 6', 'M21.500 9l-6 6'] },
  help: { stroke: ['M8 8.500l2.500-3h4L17 8v2.500l-5 3.500v2.500'], fill: [dia(12, 20, 2.2)] },
  music: { stroke: ['M9 16.500V5.500l10-2.500v11.500'], fill: ['M3.500 16.500l2-2h4v4l-2 2h-4z', 'M13.500 14.500l2-2h4v4l-2 2h-4z'] },
  vibrate: { fill: ['M9.500 3.500h5L16 5v14l-1.500 1.500h-5L8 19V5z'], stroke: ['M5 8v8', 'M2.500 10.500v3', 'M19 8v8', 'M21.500 10.500v3'] },
  back: { stroke: ['M15 4.500L7.500 12l7.500 7.500'] },
  refresh: { stroke: ['M19 8l-4-4H9L4 9v6l5 5h6l5-5v-2.500', 'M19.500 3v5.500H14'] },
  logout: { stroke: ['M11 4H6.500L4 6.500v11L6.500 20H11', 'M15 7.500l4.500 4.500-4.500 4.500', 'M19 12H9'] },
  heart: { fill: ['M12 21l-8.500-9V7l3-3h3L12 7l2.500-3h3l3 3v5z'] },
  bolt: { fill: ['M14 2L5 13.500h5.500L9 22l10-12h-6z'] },
  user: { fill: [oct(12, 7.5, 4.6), 'M4 21v-3l4-4h8l4 4v3z'] },
  lock: { fill: ['M5 11h12l2 2v8H5zM11 14v4h2v-4z'], stroke: ['M8 11V7l2-2.500h4L16 7v4'] },
  check: { stroke: ['M4.500 12.500l5 5L19.500 6.500'] },
  alert: { fill: ['M10.800 3h2.400L22 19l-1 2H3l-1-2zM11 9v6h2V9zM11 16.500v2h2v-2z'] },
  hourglass: { fill: ['M5 2.500h14V6l-5 6 5 6v3.500H5V18l5-6-5-6zM9 5.500l3 3.600 3-3.600z'] },
  cross: { stroke: ['M5.500 5.500l13 13', 'M18.500 5.500l-13 13'] },
  sword: { fill: ['M17 2.500h4.500V7L11 17.500 6.500 13z', 'M4 12.200L5.800 10.400l7.800 7.800-1.800 1.800z', dia(4.5, 19.5, 2.6)], stroke: ['M8 16l-2.500 2.500'] },
  bow: { stroke: ['M6 3l8 3 4.500 6-4.500 6-8 3', 'M6 3v18', 'M2.500 12h14'], fill: ['M16 8.500l6.500 3.500-6.500 3.500z'] },
  staff: { stroke: ['M4 20l10-10'], fill: [dia(17, 7, 4.8), dia(6.5, 5.5, 1.9), dia(19.5, 15, 1.9)] },
  monitor: { stroke: ['M2.5 4.5h19v12h-19z', 'M12 16.5v4', 'M7.5 20.5h9'] },
  keyboard: { stroke: ['M2.5 6.5h19v11h-19z', 'M5.5 10h2m2 0h2m2 0h2m2 0h1', 'M6 14h2m2 0h8'] },
  gear: {
    fill: [`M10.500 2h3l.500 2.800 2 .800 2.300-1.600 2 2-1.600 2.300.800 2 2.500.500v3l-2.500.500-.800 2 1.600 2.300-2 2-2.300-1.600-2 .800-.500 2.700h-3l-.500-2.700-2-.800-2.300 1.600-2-2 1.600-2.300-.800-2L2 13.500v-3l2.500-.500.800-2L3.700 5.700l2-2L8 5.300l2-.800z${oct(12, 12, 3.6)}`],
  },
  // Éditeur de château : outils, pièges, gardiens et actions.
  room: { stroke: ['M7 4h13v13l-3 3H4V7z', 'M4 12h6', 'M14 12h6', 'M12 12v8'] },
  wall: { stroke: ['M3 20V4h4v3.500h3V4h4v3.500h3V4h4v16z', 'M3 11.500h18', 'M3 15.700h18', 'M9 11.500v4.200', 'M15 15.700V20'] },
  // Une barricade brisée en deux : la moitié droite a glissé vers le bas, les planches sont rompues en dents, des éclats volent.
  barricade: {
    fill: [
      'M3.500 22V5.500L5.500 3l2 2.500V8H12l-1.500 1.500L12 11H7.500v4.500h3l1.500 1.500-1.500 2h-3V22z',
      'M16.500 22V7.500L18.500 5l2 2.500V22zM16.500 10.500H14L13 12l1 1.500h2.500zM16.500 17.500H14l-1 1.500 1 1.500h2.500z',
      dia(14.500, 4.500, 1.800),
      dia(11.500, 14, 1.200),
    ],
  },
  chest: { fill: ['M3 10V8l3.500-4h11L21 8v2z', 'M3 11.500h18V20H3zM10.500 11.500V16l1.500 1.500 1.500-1.500v-4.500z'] },
  eraser: { fill: ['M3 15l4.500-4.500L14 17l-3 3.500H8z', 'M9 9l5.500-5.500L21 10l-5.500 5.500z'], stroke: ['M12.500 20.500H21'] },
  spikes: { fill: ['M2.500 19L6 7l3.500 12z', 'M8.500 19L12 4l3.500 15z', 'M14.500 19L18 7l3.500 12z', 'M2.500 19.500h19V22h-19z'] },
  web: { stroke: ['M12 2.500v19', 'M2.500 12h19', 'M5.500 5.500l13 13', 'M18.500 5.500l-13 13', oct(12, 12, 5.4)] },
  gate: {
    stroke: ['M3.500 17V9L12 3l8.500 6v8', 'M8 7v10', 'M12 4v13', 'M16 7v10', 'M3.500 11h17', 'M3.500 15.500h17'],
    fill: ['M2.500 17h2L3.500 21.500z', 'M6.800 17h2.400L8 21.500z', 'M10.800 17h2.400L12 21.500z', 'M14.800 17h2.400L16 21.500z', 'M19.500 17h2L20.500 21.500z'],
  },
  'blade-h': {
    fill: [`M12 5l1.700 3.200 3.500-1.100-1.100 3.500 1.900 1.400-1.900 1.400 1.100 3.500-3.500-1.100L12 19l-1.700-3.200-3.500 1.100 1.100-3.500L6 12l1.900-1.400-1.100-3.500 3.500 1.100z${dia(12, 12, 2.2)}`],
    stroke: ['M4 9l-2.500 3L4 15', 'M20 9l2.500 3L20 15'],
  },
  'blade-v': {
    fill: [`M12 6l1.500 2.800 3-1-1 3L18 12l-2.500 1.200 1 3-3-1L12 18l-1.500-2.800-3 1 1-3L6 12l2.500-1.200-1-3 3 1z${dia(12, 12, 2)}`],
    stroke: ['M9 4l3-2.500L15 4', 'M9 20l3 2.500 3-2.500'],
  },
  mine: {
    fill: [`${oct(12, 14.5, 6.6)}${dia(12, 14.5, 2.8)}`],
    stroke: ['M12 2.500V6', 'M4.500 6.500L7 9', 'M19.500 6.500L17 9', 'M1.500 14.500H4', 'M20 14.500h2.500'],
  },
  crown: { fill: ['M3 17V6.500l5 4.500L12 3l4 8 5-4.500V17z', 'M3 18.500h18V21H3z'] },
  skull: { fill: ['M5 10L8 3.500h8L19 10v4.500L16 17v4H8v-4l-3-2.500zM7.500 10.500v3H11v-3zM13 10.500v3h3.500v-3zM11 15v2h2v-2z'] },
  undo: { stroke: ['M8.500 5.500l-5 5 5 5', 'M3.500 10.500H16l4 4v2L16 20.500H9'] },
  redo: { stroke: ['M15.500 5.500l5 5-5 5', 'M20.500 10.500H8l-4 4v2l4 4h7'] },
  hand: {
    fill: ['M7 13V6.200l1-1.200h1l1 1.200V11h.800V3.700l1-1.200h1l1 1.200V11h.800V5l1-1.200h1l1 1.200v7h.800V8.500l1-1h.800l1 1V16l-4.500 6h-7L3.500 15.500V13.800L5 12.500z'],
  },
  fit: { stroke: ['M3.500 9V3.500H9', 'M20.500 9V3.500H15', 'M3.500 15v5.500H9', 'M20.500 15v5.500H15'], fill: [dia(12, 12, 3.4)] },
  trash: { fill: ['M5.500 8.500h13L17 21.500H7zM9 11l.500 8H11v-8zM13 11v8h1.500l.500-8z'], stroke: ['M3.500 5.500h17', 'M9 5.500v-3h6v3'] },
  chevron: { stroke: ['M5 8.500l7 7 7-7'] },
  chat: { fill: ['M3 4h18v13h-8l-5 4v-4H3zM7 8v2h10V8zM7 11.500v2h7v-2z'] },
  sparkle: { fill: ['M12 1.500l2.500 8 8 2.500-8 2.500-2.500 8-2.500-8-8-2.500 8-2.500z'] },
  // Compétences des héros.
  whirl: { stroke: ['M5 13.500v-4L9.500 5H17', 'M14 2l3.500 3L14 8', 'M19 10.500v4L14.500 19H7', 'M10 22l-3.500-3L10 16'] },
  dash: { stroke: ['M9 12h12', 'M15.500 6l6 6-6 6', 'M2.500 7H7', 'M2.500 17H7'] },
  roll: { stroke: [oct(15, 12, 6.8), 'M2 7.500h4', 'M1.500 12h4', 'M2 16.500h4'], fill: [dia(15, 12, 2.6)] },
  volley: { fill: ['M5 4l3 4.500H6V21H4V8.500H2z', 'M12 2l3 4.500h-2V21h-2V6.500H9z', 'M19 4l3 4.500h-2V21h-2V8.500h-2z'] },
  disarm: { fill: ['M3 21l3-10 3 10z', 'M9 21l3-10 3 10z', 'M15 21l3-10 3 10z'], stroke: ['M4 3.500l16 16'] },
  flame: { fill: ['M12.500 1.500L14 7l4 4.500 1 4.500-2.500 4.500-2.500 1.500h-4l-3-2-2-4.500 1-4 2.500-3.500L9.500 11l2.500-2zM12 13l-3 4v1.500l2 2h2l2-2V17z'] },
  // Compétences de l'archer : repli (tir vers l'avant, recul), camouflage (œil barré), flèche entravante (flèche clouée contre un mur),
  // colère de foudre (flèche et éclair), piège de chasseur (mâchoires), flèche de poison (goutte creuse).
  retreat: { stroke: ['M9 7h12', 'M17 3l4 4-4 4', 'M15 17H3', 'M7 13l-4 4 4 4'] },
  camouflage: { stroke: ['M2 12l5-5h10l5 5-5 5H7z', 'M4 4l16 16'], fill: [dia(12, 12, 2.8)] },
  bind: { stroke: ['M2 12h12', 'M10 8l4 4-4 4'], fill: ['M17 4h4v16h-4z'] },
  thunder: { stroke: ['M2 12h5', 'M17 12h5'], fill: ['M13.500 2L7 13h4.500l-1 9L17 11h-4.500z'] },
  trap: { stroke: ['M2.500 18.500h19'], fill: ['M3 18.500l2.500-9 2.500 9z', 'M8.500 18.500l3.500-12 3.500 12z', 'M16 18.500l2.500-9 2.500 9z'] },
  poison: { fill: ['M12 1.500l6 9v5.500l-3 4.500H9l-3-4.500V10.500zM12 11l3 4-3 4-3-4z'] },
  // Compétences de l'épéiste : séisme (sol fissuré), frappe fatale (épée dressée), soin (croix), soif de sang (goutte), fureur (flammes), éveil des sentinelles (halo).
  quake: { stroke: ['M2 19h20', 'M4 19l3-6 3 4 3-9 3 7 4-3'], fill: [dia(12, 5, 2.2)] },
  deathblow: { fill: ['M11 2h2v13h-2z', 'M6 15h12v2.500H6z', 'M10.500 17.500h3V22h-3z'], stroke: ['M3.500 8l3 3', 'M20.500 8l-3 3'] },
  heal: { fill: ['M9.500 3h5v6.500H21v5h-6.500V21h-5v-6.500H3v-5h6.500z'] },
  drop: { fill: ['M12 2l6 9 1.500 4.500-3 5H7.500l-3-5L6 11z'] },
  fury: { stroke: ['M3.500 21L12 3l8.500 18', 'M8 21l4-9 4 9'] },
  halo: { stroke: ['M7 4.500l2-2h6l2 2-2 2H9z'], fill: ['M12 9.500l5 5V21H7v-6.500z'] },
  // Compétences du mage : nova (flocon), chaîne d'éclair (zigzag), faille (tirée vers le centre), emprise (œil couronné), sanctuaire (croix dans un octogone), brise-temps (cadran).
  snow: { stroke: ['M12 2v20', 'M3.500 7l17 10', 'M3.500 17l17-10'], fill: [dia(12, 12, 2.4)] },
  chain: { stroke: ['M2.500 12h4l3.500-7 4 14 3.500-7h4'] },
  rift: { stroke: ['M3 3l5 5', 'M21 3l-5 5', 'M3 21l5-5', 'M21 21l-5-5'], fill: [dia(12, 12, 3.200)] },
  mind: { stroke: ['M2 13l5-5h10l5 5-5 5H7z', 'M12 2v4'], fill: [dia(12, 13, 2.800)] },
  sanctuary: { stroke: [oct(12, 12, 9.500)], fill: ['M10.500 7h3v3.500H17v3h-3.500V17h-3v-3.500H7v-3h3.500z'] },
  clock: { stroke: [oct(12, 12, 9.500), 'M12 6.500V12l4 3'] },
  barrier: { stroke: [oct(12, 12, 10)], fill: ['M12 6l1.700 4.300L18 12l-4.300 1.700L12 18l-1.700-4.300L6 12l4.300-1.700z'] },
} as const satisfies Record<string, IconShape>

export type IconName = keyof typeof ICONS
