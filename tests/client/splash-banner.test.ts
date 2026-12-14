import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import Banner from '../../client/src/components/Banner.vue'
import SplashScreen from '../../client/src/components/SplashScreen.vue'

describe('SplashScreen', () => {
  test('affiche le titre, l’étape en cours et la progression', () => {
    const wrapper = mount(SplashScreen, { props: { progress: 0.5, label: 'Chargement de ton profil…' } })
    expect(wrapper.get('.menu-title').text()).toBe('Pylfaur')
    expect(wrapper.get('.splash-label').text()).toBe('Chargement de ton profil…')
    expect(wrapper.get('.splash-bar-fill').attributes('style')).toContain('width: 50%')
    const bar = wrapper.get('[role="progressbar"]')
    expect(bar.attributes('aria-valuenow')).toBe('50')
    expect(bar.attributes('aria-valuemin')).toBe('0')
    expect(bar.attributes('aria-valuemax')).toBe('100')
  })

  test('annoncé aux lecteurs d’écran comme un chargement en cours', () => {
    const root = mount(SplashScreen, { props: { progress: 0, label: 'x' } }).get('.splash')
    expect(root.attributes('role')).toBe('status')
    expect(root.attributes('aria-busy')).toBe('true')
  })

  test.each([[-1, 0], [0, 0], [0.333, 33], [1, 100], [4, 100]])('progression %s → %s %%', (progress, percent) => {
    const wrapper = mount(SplashScreen, { props: { progress, label: 'x' } })
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe(String(percent))
  })
})

describe('Banner', () => {
  test.each([
    ['error', 'alert', 'alert'],
    ['info', 'status', 'sparkle'],
    ['success', 'status', 'check'],
    ['warning', 'status', 'alert'],
  ] as const)('« %s » : rôle %s et icône %s', (kind, role, icon) => {
    const wrapper = mount(Banner, { props: { kind }, slots: { default: 'Un message' } })
    expect(wrapper.attributes('role')).toBe(role)
    expect(wrapper.attributes('data-kind')).toBe(kind)
    expect(wrapper.get('svg').attributes('data-icon')).toBe(icon)
    expect(wrapper.text()).toBe('Un message')
  })

  test('information par défaut, et les classes du parent passent à la racine', () => {
    const wrapper = mount(Banner, { attrs: { class: 'list-error' }, slots: { default: 'x' } })
    expect(wrapper.attributes('data-kind')).toBe('info')
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['banner', 'list-error']))
  })
})

describe('index.html', () => {
  const html = readFileSync(resolve(process.cwd(), 'client/index.html'), 'utf8')

  test('un écran d’attente statique remplit #app avant le JavaScript, avec le même titre que le splash', () => {
    const app = html.slice(html.indexOf('<div id="app">'), html.indexOf('<script type="module"'))
    expect(app).toContain('boot-splash')
    expect(app).toContain('Pylfaur')
    expect(app).toContain('role="status"')
  })

  test('la barre du navigateur prend la couleur du ciel de nuit', () => {
    expect(html).toContain('<meta name="theme-color" content="#07080f"')
  })
})
