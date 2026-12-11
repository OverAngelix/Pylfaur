import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import Icon from '../../client/src/ui/Icon.vue'
import { ICONS } from '../../client/src/ui/icons.ts'
import type { IconName } from '../../client/src/ui/icons.ts'

const names = Object.keys(ICONS) as IconName[]

describe('icônes SVG', () => {
  test.each(names)('« %s » dessine au moins une forme', (name) => {
    const shape = ICONS[name] as { fill?: readonly string[]; stroke?: readonly string[]; discs?: readonly unknown[] }
    expect((shape.fill?.length ?? 0) + (shape.stroke?.length ?? 0) + (shape.discs?.length ?? 0)).toBeGreaterThan(0)
  })

  test('le composant rend un SVG 24×24 masqué aux lecteurs d’écran, de la couleur du texte', () => {
    const wrapper = mount(Icon, { props: { name: 'swords' } })
    const svg = wrapper.get('svg')
    expect(svg.attributes('viewBox')).toBe('0 0 24 24')
    expect(svg.attributes('aria-hidden')).toBe('true')
    expect(svg.attributes('data-icon')).toBe('swords')
    expect(wrapper.findAll('path').length + wrapper.findAll('circle').length).toBeGreaterThan(0)
    expect(wrapper.html()).not.toContain('#')
  })

  test('formes pleines, disques et traits sont tous dessinés', () => {
    const wrapper = mount(Icon, { props: { name: 'trophy' } })
    expect(wrapper.findAll('path[fill="currentColor"]')).toHaveLength(ICONS.trophy.fill.length)
    expect(wrapper.findAll('path[stroke="currentColor"]')).toHaveLength(ICONS.trophy.stroke.length)
    expect(mount(Icon, { props: { name: 'staff' } }).findAll('circle')).toHaveLength(ICONS.staff.discs.length)
  })
})
