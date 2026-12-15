import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import AdminScreen from '../../client/src/screens/AdminScreen.vue'
import type { FeedbackItem } from '../../client/src/feedback-api.ts'

const NOW = new Date('2026-06-01T12:00:00.000Z')
const item = (over: Partial<FeedbackItem> = {}): FeedbackItem => ({
  id: 'a1', username: 'alice', category: 'bug', message: 'Le bouton Descendre ne répond pas.', context: { screen: 'workshop', input: 'touch', width: 390, height: 844, version: '0.1.0', level: 3, hero: 'mage' },
  status: 'new', createdAt: '2026-06-01T09:00:00.000Z', handledAt: null, ...over,
})
const items = [
  item(),
  item({ id: 'b2', username: 'bobby', category: 'idea', message: 'Des pièges de glace !', context: null, createdAt: '2026-06-01T11:50:00.000Z' }),
  item({ id: 'c3', username: 'carol', category: 'balance', message: 'Le mage est trop fort.', status: 'validated', handledAt: '2026-06-01T11:55:00.000Z' }),
]
const show = (props: Record<string, unknown> = {}) => mount(AdminScreen, { props: { items, total: 3, pending: 2, now: NOW, ...props } })

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('AdminScreen : liste', () => {
  test('une carte par retour : catégorie, auteur, date relative, message', () => {
    const wrapper = show()
    const cards = wrapper.findAll('.admin-item')
    expect(cards).toHaveLength(3)
    expect(cards[0]!.text()).toContain('Bug')
    expect(cards[0]!.text()).toContain('alice')
    expect(cards[0]!.text()).toContain('il y a 3 h')
    expect(cards[1]!.text()).toContain('il y a 10 min')
    expect(cards.map((c) => c.attributes('data-category'))).toEqual(['bug', 'idea', 'balance'])
    wrapper.unmount()
  })

  test('les messages sont du texte brut : le HTML d’un joueur ne s’exécute jamais', () => {
    const wrapper = show({ items: [item({ message: '<img src=x onerror=alert(1)><b>gras</b>' })] })
    expect(wrapper.get('[data-test="message"]').text()).toBe('<img src=x onerror=alert(1)><b>gras</b>')
    expect(wrapper.find('.admin-message img').exists()).toBe(false)
    expect(wrapper.find('.admin-message b').exists()).toBe(false)
    wrapper.unmount()
  })

  test('le contexte est replié, en toutes lettres ; absent s’il n’y en a pas', () => {
    const wrapper = show()
    const [first, second] = wrapper.findAll('.admin-item')
    expect(first!.find('details').exists()).toBe(true)
    expect(first!.find('details').attributes('open')).toBeUndefined()
    expect(first!.findAll('details li').map((li) => li.text())).toContain('Héros : Mage')
    expect(second!.find('details').exists()).toBe(false)
    wrapper.unmount()
  })

  test('un retour validé est marqué et n’a plus de bouton Valider', () => {
    const wrapper = show()
    const [first, , third] = wrapper.findAll('.admin-item')
    expect(first!.find('[data-action="validate"]').exists()).toBe(true)
    expect(third!.find('[data-action="validate"]').exists()).toBe(false)
    expect(third!.text()).toContain('Validé')
    expect(third!.find('[data-action="delete"]').exists()).toBe(true)
    wrapper.unmount()
  })

  test('chargement : squelette ; vide : un message selon l’onglet ; erreur : bandeau', async () => {
    const loading = show({ items: null })
    expect(loading.text()).toContain('Chargement…')
    expect(loading.find('[data-test="list"]').exists()).toBe(false)
    expect(loading.find('[data-test="empty"]').exists()).toBe(false)
    const empty = show({ items: [], total: 0, pending: 0 })
    expect(empty.get('[data-test="empty"]').text()).toContain('Aucun retour à traiter.')
    await empty.get('[data-tab="validated"]').trigger('click')
    expect(empty.get('[data-test="empty"]').text()).toContain('Aucun retour validé.')
    await empty.get('[data-tab="all"]').trigger('click')
    expect(empty.get('[data-test="empty"]').text()).toContain('Aucun retour pour le moment.')
    expect(show({ error: 'Serveur injoignable' }).get('[data-test="error"]').text()).toBe('Serveur injoignable')
  })

  test('plus de retours que de cartes : le dit', () => {
    expect(show({ total: 120 }).get('[data-test="more"]').text()).toBe('3 retours affichés sur 120.')
    expect(show().find('[data-test="more"]').exists()).toBe(false)
  })
})

describe('AdminScreen : filtres', () => {
  test('onglets Nouveaux, Validés, Tous, avec le nombre de nouveaux', async () => {
    const wrapper = show()
    expect(wrapper.findAll('[role="tab"]').map((t) => t.attributes('data-tab'))).toEqual(['new', 'validated', 'all'])
    expect(wrapper.get('[data-tab="new"]').attributes('aria-selected')).toBe('true')
    expect(wrapper.get('[data-test="pending"]').text()).toBe('2')
    await wrapper.get('[data-tab="validated"]').trigger('click')
    await wrapper.get('[data-tab="all"]').trigger('click')
    expect(wrapper.emitted('filter')).toEqual([[{ status: 'validated' }], [{}]])
    wrapper.unmount()
  })

  test('pas de pastille quand rien n’est à traiter', () => {
    expect(show({ pending: 0 }).find('[data-test="pending"]').exists()).toBe(false)
  })

  test('catégories : elles se combinent à l’onglet, « Toutes » les retire', async () => {
    const wrapper = show()
    await wrapper.get('.admin-category[data-category="idea"]').trigger('click')
    await wrapper.get('[data-tab="validated"]').trigger('click')
    await wrapper.get('.admin-category[data-category="all"]').trigger('click')
    expect(wrapper.emitted('filter')).toEqual([
      [{ status: 'new', category: 'idea' }],
      [{ status: 'validated', category: 'idea' }],
      [{ status: 'validated' }],
    ])
    expect(wrapper.get('.admin-category[data-category="all"]').attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
  })
})

describe('AdminScreen : actions', () => {
  test('valider envoie l’identifiant ; grisé pendant un appel', async () => {
    const wrapper = show()
    await wrapper.get('[data-action="validate"]').trigger('click')
    expect(wrapper.emitted('validate')).toEqual([['a1']])
    await wrapper.setProps({ busy: true })
    expect(wrapper.get('[data-action="validate"]').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  test('supprimer : la carte disparaît tout de suite, le serveur n’est appelé qu’après 3 secondes', async () => {
    const wrapper = show()
    await wrapper.get('.admin-item [data-action="delete"]').trigger('click')
    expect(wrapper.findAll('.admin-item')).toHaveLength(2)
    expect(wrapper.get('[data-test="undo"]').text()).toContain('Supprimé · alice')
    vi.advanceTimersByTime(2999)
    expect(wrapper.emitted('delete')).toBeUndefined()
    vi.advanceTimersByTime(1)
    expect(wrapper.emitted('delete')).toEqual([['a1']])
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="undo"]').exists()).toBe(false)
    wrapper.unmount()
  })

  test('Annuler remet la carte et n’envoie rien', async () => {
    const wrapper = show()
    await wrapper.get('.admin-item [data-action="delete"]').trigger('click')
    await wrapper.get('[data-action="undo"]').trigger('click')
    expect(wrapper.findAll('.admin-item')).toHaveLength(3)
    expect(wrapper.find('[data-test="undo"]').exists()).toBe(false)
    vi.advanceTimersByTime(10_000)
    expect(wrapper.emitted('delete')).toBeUndefined()
    wrapper.unmount()
  })

  test('plusieurs suppressions en attente : une barre chacune, annulables séparément', async () => {
    const wrapper = show()
    await wrapper.findAll('.admin-item [data-action="delete"]')[0]!.trigger('click')
    await wrapper.findAll('.admin-item [data-action="delete"]')[0]!.trigger('click')
    expect(wrapper.findAll('[data-test="undo"]')).toHaveLength(2)
    await wrapper.findAll('[data-action="undo"]')[0]!.trigger('click')
    expect(wrapper.findAll('.admin-item')).toHaveLength(2)
    vi.advanceTimersByTime(3000)
    expect(wrapper.emitted('delete')).toEqual([['b2']])
    wrapper.unmount()
  })

  test('quitter l’écran pendant le délai envoie la suppression tout de suite', async () => {
    const onDelete = vi.fn()
    const wrapper = show({ onDelete })
    await wrapper.get('.admin-item [data-action="delete"]').trigger('click')
    wrapper.unmount()
    expect(onDelete.mock.calls).toEqual([['a1']])
    vi.advanceTimersByTime(10_000)
    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  test('retour au menu et actualisation', async () => {
    const wrapper = show()
    await wrapper.get('[data-action="back"]').trigger('click')
    await wrapper.get('[data-action="refresh"]').trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
    expect(wrapper.emitted('refresh')).toHaveLength(1)
    wrapper.unmount()
  })
})
