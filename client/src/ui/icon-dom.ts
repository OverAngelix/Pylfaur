import { ICONS, ICON_SOFT_OPACITY, ICON_STROKE } from './icons.ts'
import type { IconName, IconShape } from './icons.ts'

const SVG = 'http://www.w3.org/2000/svg'

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value))
  return node
}

// Même dessin que `Icon.vue`, pour l'interface en DOM natif (HUD du raid, contrôles tactiles).
export function iconSvg(name: IconName): SVGSVGElement {
  const shape: IconShape = ICONS[name]
  const root = svg('svg', { class: 'icon', 'data-icon': name, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' })
  for (const d of shape.fill ?? []) root.append(svg('path', { d, fill: 'currentColor', 'fill-rule': 'evenodd' }))
  for (const d of shape.soft ?? []) root.append(svg('path', { d, fill: 'currentColor', 'fill-rule': 'evenodd', opacity: ICON_SOFT_OPACITY }))
  for (const d of shape.stroke ?? []) {
    root.append(svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': ICON_STROKE.width, 'stroke-linecap': ICON_STROKE.linecap, 'stroke-linejoin': ICON_STROKE.linejoin }))
  }
  return root
}
