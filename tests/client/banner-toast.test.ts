import { afterEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import Banner from '../../client/src/components/Banner.vue'

afterEach(() => vi.useRealTimers())

const show = (props: { kind?: 'error' | 'info' | 'success' | 'warning'; inline?: boolean } = {}) => mount(Banner, { props, slots: { default: 'Talent acquis' } })

describe('Banner : message flottant', () => {
  test('par défaut il flotte hors de la page ; `inline` l’y laisse', () => {
    expect(show().classes()).toContain('banner-toast')
    expect(show({ inline: true }).classes()).not.toContain('banner-toast')
  })

  test.each(['success', 'info', 'warning'] as const)('un message « %s » s’efface seul', async (kind) => {
    vi.useFakeTimers()
    const wrapper = show({ kind })
    expect(wrapper.find('.banner').exists()).toBe(true)
    vi.advanceTimersByTime(4000)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.banner').exists()).toBe(false)
  })

  test('une erreur reste jusqu’à ce qu’on la touche', async () => {
    vi.useFakeTimers()
    const wrapper = show({ kind: 'error' })
    vi.advanceTimersByTime(60_000)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.banner').attributes('role')).toBe('alert')
    await wrapper.get('.banner').trigger('click')
    expect(wrapper.find('.banner').exists()).toBe(false)
  })

  test('un message dans la page ne disparaît ni seul ni au toucher', async () => {
    vi.useFakeTimers()
    const wrapper = show({ inline: true, kind: 'success' })
    vi.advanceTimersByTime(60_000)
    await wrapper.get('.banner').trigger('click')
    expect(wrapper.find('.banner').exists()).toBe(true)
  })

  test('les feuilles de style : il flotte, et le voile des compétences n’est pas limité en largeur', () => {
    const css = readFileSync('client/src/theme.css', 'utf8')
    expect(css).toMatch(/div\.banner\.banner-toast \{ position: fixed;/)
    expect(css).toMatch(/\.list-screen\.list-screen > \.hero-picker[^{]*\{ width: auto; \}/)
  })
})
