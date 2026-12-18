import { afterEach, describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import AuthScreen from '../../client/src/screens/AuthScreen.vue'

const answer = { token: 'tok', username: 'alice', expiresAt: '2026-04-01T00:00:00.000Z' }

function stubFetch(status: number, body: unknown) {
  const fn = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fn)
  return fn
}

async function fill(wrapper: ReturnType<typeof mount>, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) await wrapper.find(`input[name="${name}"]`).setValue(value)
}

afterEach(() => vi.unstubAllGlobals())

describe('AuthScreen', () => {
  test('le panneau mobile suit la zone visible quand le clavier réduit sa hauteur', () => {
    const viewport = Object.assign(new EventTarget(), { height: 640, offsetTop: 0 })
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    vi.stubGlobal('visualViewport', viewport)
    const wrapper = mount(AuthScreen)
    const style = (wrapper.element as HTMLElement).style
    expect(style.getPropertyValue('--auth-visible-height')).toBe('640px')
    viewport.height = 340
    viewport.offsetTop = 16
    viewport.dispatchEvent(new Event('resize'))
    expect(style.getPropertyValue('--auth-visible-height')).toBe('340px')
    expect(style.getPropertyValue('--auth-visible-top')).toBe('16px')
    wrapper.unmount()
  })

  test('ouvre sur la connexion : pseudo et mot de passe seulement', () => {
    const wrapper = mount(AuthScreen)
    expect(wrapper.find('input[name="username"]').exists()).toBe(true)
    expect(wrapper.find('input[name="password"]').attributes('type')).toBe('password')
    expect(wrapper.find('input[name="confirm"]').exists()).toBe(false)
    expect(wrapper.find('button[type="submit"]').text()).toBe('Se connecter')
  })

  test('l’onglet « Créer un compte » demande une confirmation et prévient qu’il n’y a pas de récupération', async () => {
    const wrapper = mount(AuthScreen)
    await wrapper.find('[data-tab="register"]').trigger('click')
    expect(wrapper.find('input[name="confirm"]').exists()).toBe(true)
    expect(wrapper.find('button[type="submit"]').text()).toBe('Créer mon compte')
    expect(wrapper.text()).toContain('ne se récupère pas')
  })

  test('connexion réussie : appelle l’API de connexion et envoie la session', async () => {
    const fetchFn = stubFetch(200, answer)
    const wrapper = mount(AuthScreen)
    await fill(wrapper, { username: ' alice ', password: 'secret-1234' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(fetchFn.mock.calls[0]?.[0]).toBe('/api/auth/login')
    expect(JSON.parse(fetchFn.mock.calls[0]?.[1]?.body as string)).toEqual({ username: 'alice', password: 'secret-1234' })
    expect(wrapper.emitted('authenticated')?.[0]).toEqual([answer])
  })

  test('création : deux mots de passe différents n’appellent pas le serveur', async () => {
    const fetchFn = stubFetch(201, answer)
    const wrapper = mount(AuthScreen)
    await wrapper.find('[data-tab="register"]').trigger('click')
    await fill(wrapper, { username: 'alice', password: 'secret-1234', confirm: 'secret-12345' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(fetchFn).not.toHaveBeenCalled()
    expect(wrapper.find('.auth-error').text()).toContain('différents')
    expect(wrapper.emitted('authenticated')).toBeUndefined()
  })

  test('création réussie : appelle l’API d’inscription', async () => {
    const fetchFn = stubFetch(201, answer)
    const wrapper = mount(AuthScreen)
    await wrapper.find('[data-tab="register"]').trigger('click')
    await fill(wrapper, { username: 'alice', password: 'secret-1234', confirm: 'secret-1234' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(fetchFn.mock.calls[0]?.[0]).toBe('/api/auth/register')
    expect(wrapper.emitted('authenticated')).toHaveLength(1)
  })

  test('un refus affiche le motif du serveur (tentatives restantes) sans connecter', async () => {
    stubFetch(401, { error: 'Pseudo ou mot de passe incorrect (4 tentatives restantes sur 5).' })
    const wrapper = mount(AuthScreen)
    await fill(wrapper, { username: 'alice', password: 'faux-faux-faux' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.auth-error').text()).toContain('4 tentatives restantes')
    expect(wrapper.emitted('authenticated')).toBeUndefined()
  })

  test('serveur injoignable : message clair, le bouton redevient actif', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    const wrapper = mount(AuthScreen)
    await fill(wrapper, { username: 'alice', password: 'secret-1234' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.auth-error').text()).toBe('Serveur injoignable')
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  test('affiche le message d’information (session expirée)', () => {
    const wrapper = mount(AuthScreen, { props: { notice: 'Ta session a expiré, reconnecte-toi.' } })
    expect(wrapper.find('.auth-notice').text()).toContain('expiré')
    expect(wrapper.get('.auth-notice').attributes('data-kind')).toBe('info')
  })

  test('changer d’onglet efface l’erreur', async () => {
    stubFetch(401, { error: 'incorrect' })
    const wrapper = mount(AuthScreen)
    await fill(wrapper, { username: 'alice', password: 'faux-faux-faux' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.auth-error').exists()).toBe(true)
    await wrapper.find('[data-tab="register"]').trigger('click')
    expect(wrapper.find('.auth-error').exists()).toBe(false)
  })
})
