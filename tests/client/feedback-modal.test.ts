import { afterEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import FeedbackModal from '../../client/src/components/FeedbackModal.vue'
import { CLIENT_VERSION } from '../../client/src/feedback-context.ts'

afterEach(() => vi.unstubAllGlobals())

const open = (props: Record<string, unknown> = {}) => mount(FeedbackModal, { props: { screen: 'menu', level: 3, hero: 'mage', ...props }, attachTo: document.body })
const write = async (wrapper: ReturnType<typeof open>, text: string) => wrapper.get('textarea').setValue(text)

describe('FeedbackModal', () => {
  test('quatre catégories, Bug choisi au départ ; en choisir une autre', async () => {
    const wrapper = open()
    const radios = wrapper.findAll('[role="radio"]')
    expect(radios.map((r) => r.text())).toEqual(['Bug', 'Idée', 'Équilibrage', 'Autre'])
    expect(radios.map((r) => r.attributes('aria-checked'))).toEqual(['true', 'false', 'false', 'false'])
    await wrapper.get('[data-category="balance"]').trigger('click')
    expect(wrapper.get('[data-category="balance"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.get('[data-category="bug"]').attributes('aria-checked')).toBe('false')
    wrapper.unmount()
  })

  test('« Envoyer » reste grisé sous 10 caractères, avec ce qu’il manque ; le compteur suit', async () => {
    const wrapper = open()
    expect(wrapper.get('[data-action="send"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-test="hint"]').text()).toBe('Encore 10 caractères au moins.')
    await write(wrapper, 'Trop cour')
    expect(wrapper.get('[data-test="hint"]').text()).toBe('Encore 1 caractère au moins.')
    expect(wrapper.get('[data-test="count"]').text()).toContain('9 / 1000')
    await write(wrapper, '          x          ')
    expect(wrapper.get('[data-action="send"]').attributes('disabled')).toBeDefined() // les espaces ne comptent pas
    await write(wrapper, 'Assez long !')
    expect(wrapper.get('[data-action="send"]').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  test('la zone de texte est limitée à 1 000 caractères', () => {
    const wrapper = open()
    expect(wrapper.get('textarea').attributes('maxlength')).toBe('1000')
    wrapper.unmount()
  })

  test('envoyer : catégorie, message sans espaces autour, et contexte joint par défaut', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const wrapper = open()
    await wrapper.get('[data-category="idea"]').trigger('click')
    await write(wrapper, '   Plus de pièges, svp.   ')
    await wrapper.get('[data-action="send"]').trigger('click')
    const [[sent]] = wrapper.emitted('submit') as unknown as [[{ category: string; message: string; context: Record<string, unknown> }]]
    expect(sent.category).toBe('idea')
    expect(sent.message).toBe('Plus de pièges, svp.')
    expect(sent.context).toEqual({ screen: 'menu', input: 'touch', width: window.innerWidth, height: window.innerHeight, version: CLIENT_VERSION, level: 3, hero: 'mage' })
    wrapper.unmount()
  })

  test('les infos jointes sont montrées telles qu’elles partiront ; décochées, rien ne part', async () => {
    const wrapper = open()
    const lines = wrapper.findAll('[data-test="preview"] li').map((li) => li.text())
    expect(lines[0]).toBe('Écran : menu')
    expect(lines).toContain('Niveau du château : 3')
    expect(lines).toContain('Héros : Mage')
    await wrapper.get('[data-test="attach"]').setValue(false)
    expect(wrapper.find('[data-test="preview"]').exists()).toBe(false)
    await write(wrapper, 'Un message sans contexte.')
    await wrapper.get('[data-action="send"]').trigger('click')
    const [[sent]] = wrapper.emitted('submit') as unknown as [[{ context: unknown }]]
    expect(sent.context).toBeNull()
    wrapper.unmount()
  })

  test('sans niveau ni héros connus, ils ne sont pas annoncés', () => {
    const wrapper = open({ level: undefined, hero: undefined })
    expect(wrapper.findAll('[data-test="preview"] li').map((li) => li.text()).join('|')).not.toMatch(/Niveau|Héros/)
    wrapper.unmount()
  })

  test('envoi en cours : bouton grisé « Envoi… » ; erreur du serveur affichée', async () => {
    const wrapper = open({ busy: true })
    await write(wrapper, 'Un message assez long.')
    expect(wrapper.get('[data-action="send"]').text()).toBe('Envoi…')
    expect(wrapper.get('[data-action="send"]').attributes('disabled')).toBeDefined()
    await wrapper.setProps({ busy: false, error: 'Déjà 5 retours aujourd’hui : reviens demain, merci !' })
    expect(wrapper.get('[data-test="error"]').text()).toContain('Déjà 5 retours')
    expect(wrapper.get('textarea').element.value).toBe('Un message assez long.') // le texte n'est pas perdu
    wrapper.unmount()
  })

  test('une fois envoyé : remerciement et bouton Fermer', async () => {
    const wrapper = open({ done: true })
    expect(wrapper.get('[data-test="thanks"]').text()).toContain('Merci, c’est transmis')
    expect(wrapper.find('textarea').exists()).toBe(false)
    await wrapper.get('[data-action="close"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })

  test('Annuler et Échap ferment ; la zone de texte a le focus', async () => {
    const wrapper = open()
    await wrapper.vm.$nextTick()
    expect(document.activeElement).toBe(wrapper.get('textarea').element)
    await wrapper.get('[data-action="cancel"]').trigger('click')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(2)
    wrapper.unmount()
  })

  test('l’écouteur du clavier est retiré à la fermeture', () => {
    const wrapper = open()
    wrapper.unmount()
    const spy = vi.fn()
    window.addEventListener('keydown', spy)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    window.removeEventListener('keydown', spy)
    expect(spy).toHaveBeenCalledOnce()
  })
})
