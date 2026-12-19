import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import Icon from '../../client/src/ui/Icon.vue'
import { ICONS, ICON_SOFT_OPACITY, ICON_STROKE } from '../../client/src/ui/icons.ts'
import type { IconName, IconShape } from '../../client/src/ui/icons.ts'
import { iconSvg } from '../../client/src/ui/icon-dom.ts'
import { iconUrl } from '../../client/src/scene/tokens.ts'

const names = Object.keys(ICONS) as IconName[]

// Sommets d'un chemin fait de M, L, H, V et Z, absolus ou relatifs.
function points(d: string): [number, number][] {
  const out: [number, number][] = []
  let [x, y, startX, startY] = [0, 0, 0, 0]
  for (const [, command, rest] of d.matchAll(/([MLHVZmlhvz])([^MLHVZmlhvz]*)/g)) {
    const values = (rest!.match(/-?(\d+\.?\d*|\.\d+)/g) ?? []).map(Number)
    const relative = command === command!.toLowerCase()
    const kind = command!.toUpperCase()
    if (kind === 'Z') {
      ;[x, y] = [startX, startY]
      continue
    }
    const step = kind === 'H' || kind === 'V' ? 1 : 2
    for (let i = 0; i < values.length; i += step) {
      if (kind === 'H') x = (relative ? x : 0) + values[i]!
      else if (kind === 'V') y = (relative ? y : 0) + values[i]!
      else [x, y] = [(relative ? x : 0) + values[i]!, (relative ? y : 0) + values[i + 1]!]
      if (kind === 'M' && i === 0) [startX, startY] = [x, y]
      out.push([x, y])
    }
  }
  return out
}

describe('icônes SVG', () => {
  test.each(names)('« %s » dessine au moins une forme', (name) => {
    const shape: IconShape = ICONS[name]
    expect((shape.fill?.length ?? 0) + (shape.stroke?.length ?? 0) + (shape.soft?.length ?? 0)).toBeGreaterThan(0)
  })

  test.each(names)('« %s » : que des segments droits (ni courbe ni arc)', (name) => {
    const shape: IconShape = ICONS[name]
    for (const d of [...(shape.fill ?? []), ...(shape.soft ?? []), ...(shape.stroke ?? [])]) expect(d).toMatch(/^[MLHVZmlhvz0-9 .-]+$/)
  })

  test.each(names)('« %s » tient dans la grille de 24, épaisseur du trait comprise', (name) => {
    const shape: IconShape = ICONS[name]
    const margin = ICON_STROKE.width / 2
    for (const [paths, min] of [[shape.fill ?? [], 0], [shape.soft ?? [], 0], [shape.stroke ?? [], margin]] as const) {
      for (const [x, y] of paths.flatMap(points)) {
        for (const v of [x, y]) {
          expect(v).toBeGreaterThanOrEqual(min)
          expect(v).toBeLessThanOrEqual(24 - min)
        }
      }
    }
  })

  test('le composant rend un SVG 24×24 masqué aux lecteurs d’écran, de la couleur du texte', () => {
    const wrapper = mount(Icon, { props: { name: 'swords' } })
    const svg = wrapper.get('svg')
    expect(svg.attributes('viewBox')).toBe('0 0 24 24')
    expect(svg.attributes('aria-hidden')).toBe('true')
    expect(svg.attributes('data-icon')).toBe('swords')
    expect(wrapper.findAll('path').length).toBeGreaterThan(0)
    expect(wrapper.html()).not.toContain('#')
  })

  test('formes pleines et traits sont tous dessinés', () => {
    const wrapper = mount(Icon, { props: { name: 'trophy' } })
    expect(wrapper.findAll('path[fill="currentColor"]')).toHaveLength(ICONS.trophy.fill.length)
    expect(wrapper.findAll('path[stroke="currentColor"]')).toHaveLength(ICONS.trophy.stroke.length)
  })
})

describe('demi-tons', () => {
  test('le bois et la pierre ont du relief : des formes pleines et des formes à demi-ton', () => {
    for (const name of ['wood', 'stone'] as const) {
      expect(ICONS[name].fill.length, name).toBeGreaterThan(0)
      expect(ICONS[name].soft.length, name).toBeGreaterThan(0)
    }
  })

  test('les trois rendus atténuent les formes à demi-ton de la même façon', () => {
    const count = ICONS.wood.soft.length
    const vue = mount(Icon, { props: { name: 'wood' } }).findAll(`path[opacity="${ICON_SOFT_OPACITY}"]`)
    const dom = iconSvg('wood').querySelectorAll(`path[opacity="${ICON_SOFT_OPACITY}"]`)
    const token = new DOMParser().parseFromString(decodeURIComponent(iconUrl('wood').split(',')[1]!), 'image/svg+xml').querySelectorAll(`path[opacity="${ICON_SOFT_OPACITY}"]`)
    expect([vue.length, dom.length, token.length]).toEqual([count, count, count])
  })

  test('les formes pleines d’une icône sans demi-ton restent à pleine opacité', () => {
    expect(mount(Icon, { props: { name: 'trophy' } }).find('path[opacity]').exists()).toBe(false)
  })
})

describe('style du trait', () => {
  const expected = { width: String(ICON_STROKE.width), linecap: 'butt', linejoin: 'miter' }

  test('bouts droits et angles vifs, comme les plaques', () => {
    expect(ICON_STROKE).toEqual({ width: 2.2, linecap: 'butt', linejoin: 'miter' })
  })

  test('les trois rendus (Vue, DOM natif, jetons de l’éditeur) tracent pareil', () => {
    const read = (node: Element) => ({ width: node.getAttribute('stroke-width'), linecap: node.getAttribute('stroke-linecap'), linejoin: node.getAttribute('stroke-linejoin') })
    const vue = mount(Icon, { props: { name: 'bow' } }).get('path[stroke="currentColor"]').element
    const dom = iconSvg('bow').querySelector('path[stroke="currentColor"]')!
    const token = new DOMParser().parseFromString(decodeURIComponent(iconUrl('bow').split(',')[1]!), 'image/svg+xml').querySelector('path[stroke]')!
    for (const node of [vue, dom, token]) expect(read(node)).toEqual(expected)
  })
})

