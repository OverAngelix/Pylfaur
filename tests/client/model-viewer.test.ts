import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const viewer = vi.hoisted(() => ({
  load: vi.fn(async () => ({ clips: ['open'], triangles: 1332, drawCalls: 5, kilobytes: 50 })),
  setView: vi.fn(),
  setClip: vi.fn(),
  playOnly: vi.fn(),
  showSkeleton: vi.fn(),
  showWireframe: vi.fn(),
  dispose: vi.fn(),
  thumbnails: vi.fn(async () => {}),
}))

vi.mock('../../client/src/models/model-viewer.ts', () => ({
  ModelViewer: class {
    load = viewer.load
    setView = viewer.setView
    setClip = viewer.setClip
    playOnly = viewer.playOnly
    showSkeleton = viewer.showSkeleton
    showWireframe = viewer.showWireframe
    dispose = viewer.dispose
  },
  renderThumbnails: viewer.thumbnails,
}))

import ModelApp from '../../client/src/models/ModelApp.vue'
import { MODELS, STYLES, findModel } from '../../client/src/models/model-catalog.ts'
import { parseModelPath } from '../../client/src/models/model-route.ts'

const open = async (path: string) => {
  history.replaceState(null, '', path)
  const wrapper = mount(ModelApp, { attachTo: document.body })
  await flushPromises()
  return wrapper
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => {
  document.body.innerHTML = ''
  history.replaceState(null, '', '/')
})

describe('adresses du lecteur', () => {
  test('liste, modèle, et le reste au jeu', () => {
    expect(parseModelPath('/model')).toEqual({ page: 'list' })
    expect(parseModelPath('/model/')).toEqual({ page: 'list' })
    expect(parseModelPath('/model/e-chest')).toEqual({ page: 'model', id: 'e-chest' })
    expect(parseModelPath('/model/effets')).toEqual({ page: 'effects' })
    for (const path of ['/', '/models/e-chest.glb', '/modeles', '/model/a/b']) expect(parseModelPath(path), path).toBeNull()
  })
})

describe('lecteur de modèles', () => {
  test('la liste présente chaque style et ses objets, rangés par famille', async () => {
    const wrapper = await open('/model')
    expect(wrapper.findAll('.models-style')).toHaveLength(STYLES.length)
    expect(wrapper.findAll('.models-style nav a')).toHaveLength(MODELS.length)
    expect(wrapper.findAll('h3').map((h) => h.text())).toEqual(['Château', 'Pièges', 'Héros', 'Alliés', 'Gardiens'])
    expect(viewer.thumbnails).toHaveBeenCalledTimes(1)
    expect(viewer.load).not.toHaveBeenCalled()
  })

  test('une page de modèle le charge et propose ses animations', async () => {
    const wrapper = await open('/model/e-chest')
    expect(viewer.load).toHaveBeenCalledWith(findModel('e-chest'), false)
    expect(wrapper.text()).toContain(`${(1332).toLocaleString('fr-FR')} triangles`)
    const clip = wrapper.get('[data-clip="open"]')
    expect(clip.text()).toBe('Ouverture')
    // Seule l'ambiance joue au départ : l'ouverture attend un clic.
    expect(clip.attributes('aria-pressed')).toBe('false')
    await clip.trigger('click')
    expect(viewer.setClip).toHaveBeenLastCalledWith('open', true)
    await clip.trigger('click')
    expect(viewer.setClip).toHaveBeenLastCalledWith('open', false)
    await wrapper.get('[data-view="front"]').trigger('click')
    expect(viewer.setView).toHaveBeenCalledWith('front')
  })

  test('changer d’objet charge l’autre modèle et recadre ; un seul style, pas de sélecteur', async () => {
    const wrapper = await open('/model/e-chest')
    expect(wrapper.find('[data-style]').exists()).toBe(STYLES.length > 1)
    await wrapper.get('[data-object="blade-h"]').trigger('click')
    await flushPromises()
    expect(location.pathname).toBe('/model/e-blade-h')
    expect(viewer.load).toHaveBeenLastCalledWith(findModel('e-blade-h'), false)
  })

  test('un héros joue une animation à la fois, ses compétences portent leur nom', async () => {
    viewer.load.mockResolvedValueOnce({ clips: ['death', 'skill2', 'idle', 'skill1'], triangles: 7000, drawCalls: 4, kilobytes: 580 })
    const wrapper = await open('/model/e-hero-sword')
    const buttons = () => wrapper.findAll('[data-clip]')
    expect(buttons().map((b) => b.text())).toEqual(['Attente', 'Tourbillon', 'Garde', 'Mort'])
    expect(buttons().map((b) => b.attributes('aria-pressed'))).toEqual(['true', 'false', 'false', 'false'])
    await wrapper.get('[data-clip="skill2"]').trigger('click')
    expect(viewer.playOnly).toHaveBeenCalledWith('skill2')
    expect(viewer.setClip).not.toHaveBeenCalled()
    expect(buttons().map((b) => b.attributes('aria-pressed'))).toEqual(['false', 'false', 'true', 'false'])
  })

  test('un héros s’inspecte : pose de base, squelette et maillage', async () => {
    const wrapper = await open('/model/e-hero-mage')
    await wrapper.get('[data-inspect="rest"]').trigger('click')
    expect(viewer.playOnly).toHaveBeenLastCalledWith('')
    await wrapper.get('[data-inspect="skeleton"]').trigger('click')
    expect(viewer.showSkeleton).toHaveBeenLastCalledWith(true)
    await wrapper.get('[data-inspect="wireframe"]').trigger('click')
    await wrapper.get('[data-inspect="wireframe"]').trigger('click')
    expect(viewer.showWireframe).toHaveBeenLastCalledWith(false)
    expect((await open('/model/e-chest')).find('[data-inspect]').exists()).toBe(false)
  })

  test('un modèle inconnu ou illisible le dit', async () => {
    expect((await open('/model/z-dragon')).text()).toContain('Modèle inconnu')
    viewer.load.mockRejectedValueOnce(new Error('Fichier introuvable : /models/e-wall.glb'))
    expect((await open('/model/e-wall')).get('[role="alert"]').text()).toContain('introuvable')
  })

  test('retour à la liste : le rendu 3D est libéré', async () => {
    const wrapper = await open('/model/e-wall')
    await wrapper.get('header a').trigger('click')
    await flushPromises()
    expect(viewer.dispose).toHaveBeenCalled()
    expect(wrapper.find('.models-list').exists()).toBe(true)
  })
})
