import { describe, expect, test } from 'vitest'
import { iconSvg } from '../../client/src/ui/icon-dom.ts'
import { ICONS } from '../../client/src/ui/icons.ts'
import type { IconName } from '../../client/src/ui/icons.ts'

const names = Object.keys(ICONS) as IconName[]

describe('iconSvg (DOM natif)', () => {
  test.each(names)('« %s » : un SVG 24×24 avec toutes ses formes', (name) => {
    const svg = iconSvg(name)
    const shape = ICONS[name] as { fill?: readonly string[]; stroke?: readonly string[]; discs?: readonly unknown[] }
    expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg')
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24')
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    expect(svg.getAttribute('data-icon')).toBe(name)
    expect(svg.querySelectorAll('path[fill="currentColor"]')).toHaveLength(shape.fill?.length ?? 0)
    expect(svg.querySelectorAll('path[stroke="currentColor"]')).toHaveLength(shape.stroke?.length ?? 0)
    expect(svg.querySelectorAll('circle')).toHaveLength(shape.discs?.length ?? 0)
  })

  test('même dessin que le composant Vue : mêmes chemins', async () => {
    const { mount } = await import('@vue/test-utils')
    const { default: Icon } = await import('../../client/src/ui/Icon.vue')
    for (const name of names) {
      const fromVue = mount(Icon, { props: { name } }).findAll('path').map((p) => p.attributes('d'))
      const fromDom = [...iconSvg(name).querySelectorAll('path')].map((p) => p.getAttribute('d'))
      expect(fromDom.sort()).toEqual(fromVue.sort())
    }
  })
})
