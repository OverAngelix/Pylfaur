import { ICONS } from './icons.ts'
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
  for (const [cx, cy, r] of shape.discs ?? []) root.append(svg('circle', { cx, cy, r, fill: 'currentColor' }))
  for (const d of shape.stroke ?? []) {
    root.append(svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
  }
  return root
}
