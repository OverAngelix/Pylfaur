import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { CASTLE_BUDGET, TRAP_COST, WALL_COST } from '@pylfaur/sim'
import { emptyModularCastle, limitsForLevel } from '@pylfaur/sim'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import { readEditorState } from '../../client/src/editor/editor-ui-state.ts'
import EditorPanel from '../../client/src/screens/EditorPanel.vue'

function panel(editor = new CastleEditor(), props: { handMode?: boolean; notice?: string } = {}) {
  return mount(EditorPanel, { props: { state: readEditorState(editor), handMode: false, ...props } })
}

describe('EditorPanel : contenu', () => {
  test('montre le budget, les dix-huit outils (cinq de base, sept pièges, six gardiens) et leurs coûts', () => {
    const wrapper = panel()
    expect(wrapper.get('[data-test="budget"]').text()).toBe(`0 / ${CASTLE_BUDGET}`)
    const tools = wrapper.findAll('.tool[data-tool]')
    expect(tools.map((t) => t.attributes('data-tool'))).toEqual(['room', 'wall', 'barricade', 'treasure', 'erase', 'spikes', 'fire', 'glue', 'gate', 'blade-h', 'blade-v', 'mine', 'soldier', 'bowman', 'priest', 'shield', 'chief', 'darkmage'])
    expect(wrapper.get('[data-tool="chief"]').text()).toContain('25 pts')
    expect(wrapper.get('[data-tool="spikes"]').text()).toContain(`${TRAP_COST} pts`)
    expect(wrapper.get('[data-tool="wall"]').text()).toContain(`${WALL_COST} pts`)
    expect(wrapper.get('[data-tool="room"]').text()).not.toContain('pts')
  })

  test('l’outil actif est signalé, pour l’œil et pour les lecteurs d’écran', () => {
    const editor = new CastleEditor()
    editor.setTool('barricade')
    const wrapper = panel(editor)
    expect(wrapper.get('[data-tool="barricade"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-tool="barricade"]').classes()).toContain('tool-active')
    expect(wrapper.get('[data-tool="wall"]').attributes('aria-pressed')).toBe('false')
  })

  test('le budget se remplit avec le coût et passe en « plein » à zéro restant', () => {
    const editor = new CastleEditor()
    editor.setTool('spikes')
    for (const x of [1, 2, 6]) editor.paintOnce(x, 1)
    let wrapper = panel(editor)
    expect(wrapper.get('[data-test="budget"]').text()).toBe(`${3 * TRAP_COST} / ${CASTLE_BUDGET}`)
    expect(wrapper.get('.panel-budget-fill').attributes('style')).toContain('30%')
    expect(wrapper.get('.panel-budget').classes()).not.toContain('panel-budget-full')
    for (const x of [3, 4, 5, 7, 9, 10, 11]) editor.paintOnce(x, 1)
    wrapper = panel(editor)
    expect(wrapper.get('.panel-budget').classes()).toContain('panel-budget-full')
  })

  test('affiche l’information de chargement quand il y en a une', () => {
    expect(panel().find('.panel-notice').exists()).toBe(false)
    expect(panel(new CastleEditor(), { notice: 'Ton château publié est chargé.' }).get('.panel-notice').text()).toBe('Ton château publié est chargé.')
  })
})

describe('EditorPanel : validité', () => {
  test('château valide : pas d’erreur, bouton Tester actif', () => {
    const wrapper = panel()
    expect(wrapper.find('.panel-errors').exists()).toBe(false)
    expect(wrapper.get('[data-action="test"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('.panel-test-hint').exists()).toBe(false)
  })

  test('château invalide : erreurs en français, bouton Tester grisé et expliqué', () => {
    const editor = new CastleEditor()
    editor.setTool('wall')
    editor.paintOnce(8, 3)
    editor.paintOnce(4, 6)
    const wrapper = panel(editor)
    expect(wrapper.get('.panel-errors').text()).toContain('Aucun chemin ne mène du départ au trésor.')
    expect(wrapper.get('[data-action="test"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('.panel-test-hint').text()).toContain('Corrige')
  })

  test('un refus de pose est affiché', () => {
    const editor = new CastleEditor()
    editor.paintOnce(0, 4)
    expect(panel(editor).get('.panel-refusal').text()).toContain('contour')
  })
})

describe('EditorPanel : actions', () => {
  test('annuler et refaire sont grisés tant qu’il n’y a rien à faire', async () => {
    const editor = new CastleEditor()
    let wrapper = panel(editor)
    expect(wrapper.get('[data-action="undo"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-action="redo"]').attributes('disabled')).toBeDefined()
    editor.paintOnce(4, 4)
    wrapper = panel(editor)
    expect(wrapper.get('[data-action="undo"]').attributes('disabled')).toBeUndefined()
    editor.undo()
    wrapper = panel(editor)
    expect(wrapper.get('[data-action="redo"]').attributes('disabled')).toBeUndefined()
  })

  test('chaque bouton envoie son événement', async () => {
    const editor = new CastleEditor()
    editor.paintOnce(4, 4)
    editor.undo()
    editor.paintOnce(5, 5)
    editor.undo()
    const wrapper = panel(editor)
    await wrapper.get('[data-tool="spikes"]').trigger('click')
    await wrapper.get('[data-action="redo"]').trigger('click')
    await wrapper.get('[data-action="hand"]').trigger('click')
    await wrapper.get('[data-action="fit"]').trigger('click')
    await wrapper.get('[data-action="clear"]').trigger('click')
    await wrapper.get('[data-action="test"]').trigger('click')
    await wrapper.get('.panel-back').trigger('click')
    expect(wrapper.emitted('selectTool')).toEqual([['spikes']])
    for (const name of ['redo', 'selectHand', 'fit', 'clear', 'test', 'back']) expect(wrapper.emitted(name), name).toHaveLength(1)
  })

  test('un bouton grisé n’envoie rien', async () => {
    const wrapper = panel()
    await wrapper.get('[data-action="undo"]').trigger('click')
    await wrapper.get('[data-action="test"]').element.dispatchEvent(new Event('click'))
    expect(wrapper.emitted('undo')).toBeUndefined()
  })

  test('le mode main est signalé quand il est actif', () => {
    expect(panel().get('[data-action="hand"]').classes()).not.toContain('tool-active')
    const on = panel(new CastleEditor(), { handMode: true }).get('[data-action="hand"]')
    expect(on.classes()).toContain('tool-active')
    expect(on.attributes('aria-pressed')).toBe('true')
  })
})

describe('EditorPanel : salles', () => {
  test('compteur de salles, et l’aide change selon l’outil ; les modèles n’apparaissent qu’une fois une salle désignée', () => {
    const editor = new CastleEditor()
    let wrapper = panel(editor)
    expect(wrapper.get('[data-test="room-count"]').text()).toBe('4 / 16')
    expect(wrapper.find('[data-test="room-hint"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Choisis l’outil « Salle »')
    expect(wrapper.find('[data-model]').exists()).toBe(false)
    expect(wrapper.find('[data-test="room-focus"]').exists()).toBe(false)
    editor.setTool('room')
    wrapper = panel(editor)
    expect(wrapper.get('[data-test="room-hint"]').text()).toContain('case verte +')
    editor.addRoom(2)
    wrapper = panel(editor)
    expect(wrapper.get('[data-test="room-count"]').text()).toBe('5 / 16')
  })

  test('la salle désignée : son modèle, ses cases libres, les huit modèles, Déplacer et Retirer', () => {
    const editor = new CastleEditor()
    editor.setRoom(1, 'chicane')
    editor.setTool('room')
    editor.focus(1)
    const wrapper = panel(editor)
    expect(wrapper.get('[data-test="room-focus"]').text()).toContain('Chicane')
    expect(wrapper.get('[data-test="room-focus"]').text()).toContain('colonne 2, ligne 1')
    expect(wrapper.get('[data-test="room-focus"]').text()).toContain('23 cases libres')
    expect(wrapper.findAll('[data-model]')).toHaveLength(8)
    expect(wrapper.get('[data-model="chicane"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-model="square"]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('[data-action="move-room"]').text()).toBe('Déplacer')
    expect(wrapper.get('[data-action="remove-room"]').classes()).not.toContain('action-unavailable')
  })

  test('toucher un modèle, Déplacer, Retirer ou Annuler envoie son événement', async () => {
    const editor = new CastleEditor()
    editor.setTool('room')
    editor.focus(5)
    let wrapper = panel(editor)
    await wrapper.get('[data-model="arena"]').trigger('click')
    await wrapper.get('[data-action="move-room"]').trigger('click')
    await wrapper.get('[data-action="remove-room"]').trigger('click')
    expect(wrapper.emitted('chooseRoom')).toEqual([[5, 'arena']])
    expect(wrapper.emitted('startMove')).toEqual([[5]])
    expect(wrapper.emitted('removeRoom')).toEqual([[5]])
    editor.startMove(5)
    wrapper = panel(editor)
    expect(wrapper.get('[data-action="move-room"]').text()).toBe('Annuler le déplacement')
    expect(wrapper.get('[data-action="move-room"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-test="move-hint"]').text()).toContain('case bleue')
    await wrapper.get('[data-action="move-room"]').trigger('click')
    expect(wrapper.emitted('cancelMove')).toHaveLength(1)
  })

  test('Retirer est grisé quand le retrait est impossible (deux salles seulement)', () => {
    const editor = new CastleEditor(emptyModularCastle(['square', 'square', ...Array<null>(10).fill(null)]))
    editor.setTool('room')
    editor.focus(0)
    expect(panel(editor).get('[data-action="remove-room"]').classes()).toContain('action-unavailable')
  })
})

describe('EditorPanel : sous-menus des pièges et des gardiens', () => {
  const drawer = (wrapper: ReturnType<typeof panel>, group: 'trap' | 'guardian') => wrapper.get(`#drawer-${group}`)
  const head = (wrapper: ReturnType<typeof panel>, group: 'trap' | 'guardian') => wrapper.get(`[data-category="${group}"]`)
  const hidden = (wrapper: ReturnType<typeof panel>, group: 'trap' | 'guardian') => drawer(wrapper, group).attributes('style')?.includes('display: none') ?? false

  test('fermés au départ, avec leur titre et l’invite de choix', () => {
    const wrapper = panel()
    for (const group of ['trap', 'guardian'] as const) {
      expect(head(wrapper, group).attributes('aria-expanded')).toBe('false')
      expect(head(wrapper, group).attributes('aria-controls')).toBe(`drawer-${group}`)
      expect(hidden(wrapper, group)).toBe(true)
    }
    expect(head(wrapper, 'trap').text()).toContain('Pièges')
    expect(head(wrapper, 'trap').text()).toContain('Choisis un piège')
    expect(head(wrapper, 'guardian').text()).toContain('Choisis un gardien')
  })

  test('un clic sur la ligne ouvre le sous-menu, un second le referme', async () => {
    const wrapper = panel()
    await head(wrapper, 'trap').trigger('click')
    expect(head(wrapper, 'trap').attributes('aria-expanded')).toBe('true')
    expect(hidden(wrapper, 'trap')).toBe(false)
    expect(wrapper.get('.panel-traps').classes()).toContain('category-open')
    await head(wrapper, 'trap').trigger('click')
    expect(hidden(wrapper, 'trap')).toBe(true)
  })

  test('accordéon : un seul sous-menu ouvert à la fois', async () => {
    const wrapper = panel()
    await head(wrapper, 'trap').trigger('click')
    await head(wrapper, 'guardian').trigger('click')
    expect(hidden(wrapper, 'trap')).toBe(true)
    expect(hidden(wrapper, 'guardian')).toBe(false)
    expect(head(wrapper, 'trap').attributes('aria-expanded')).toBe('false')
  })

  test('le sous-menu des pièges contient les sept pièges, celui des gardiens les six gardiens', () => {
    const wrapper = panel()
    expect(drawer(wrapper, 'trap').findAll('[data-tool]').map((b) => b.attributes('data-tool'))).toEqual(['spikes', 'fire', 'glue', 'gate', 'blade-h', 'blade-v', 'mine'])
    expect(drawer(wrapper, 'guardian').findAll('[data-tool]').map((b) => b.attributes('data-tool'))).toEqual(['soldier', 'bowman', 'priest', 'shield', 'chief', 'darkmage'])
  })

  test('choisir un outil l’envoie et laisse le sous-menu ouvert, pour en poser plusieurs de suite', async () => {
    const wrapper = panel()
    await head(wrapper, 'trap').trigger('click')
    await wrapper.get('[data-tool="mine"]').trigger('click')
    await wrapper.get('[data-tool="spikes"]').trigger('click')
    expect(wrapper.emitted('selectTool')).toEqual([['mine'], ['spikes']])
    expect(hidden(wrapper, 'trap')).toBe(false)
    expect(head(wrapper, 'trap').attributes('aria-expanded')).toBe('true')
  })

  test('même chose pour les gardiens : le sous-menu reste ouvert après un soldat', async () => {
    const wrapper = panel()
    await head(wrapper, 'guardian').trigger('click')
    await wrapper.get('[data-tool="soldier"]').trigger('click')
    expect(wrapper.emitted('selectTool')).toEqual([['soldier']])
    expect(hidden(wrapper, 'guardian')).toBe(false)
  })

  test('un outil verrouillé du sous-menu n’envoie rien et ne le ferme pas', async () => {
    const editor = new CastleEditor()
    const wrapper = mount(EditorPanel, { props: { state: { ...readEditorState(editor), lockedTools: ['chief'] }, handMode: false } })
    await head(wrapper, 'guardian').trigger('click')
    await wrapper.get('[data-tool="chief"]').trigger('click')
    expect(wrapper.emitted('selectTool')).toBeUndefined()
    expect(hidden(wrapper, 'guardian')).toBe(false)
  })

  test('choisir un outil de base referme aussi le sous-menu ouvert', async () => {
    const wrapper = panel()
    await head(wrapper, 'guardian').trigger('click')
    await wrapper.get('[data-tool="wall"]').trigger('click')
    expect(hidden(wrapper, 'guardian')).toBe(true)
  })

  test('la ligne repliée montre l’outil choisi, son coût et son icône, et s’allume', () => {
    const editor = new CastleEditor()
    editor.setTool('chief')
    const wrapper = panel(editor)
    expect(head(wrapper, 'guardian').text()).toContain('Chef · 25 pts')
    expect(head(wrapper, 'guardian').find('svg[data-icon="crown"]').exists()).toBe(true)
    expect(wrapper.get('.panel-guardians').classes()).toContain('category-active')
    expect(wrapper.get('.panel-traps').classes()).not.toContain('category-active')
    expect(head(wrapper, 'trap').text()).toContain('Choisis un piège')
  })

  test('la main active : les lignes repliées n’affichent plus le dernier outil choisi', () => {
    const editor = new CastleEditor()
    editor.setTool('fire')
    const wrapper = mount(EditorPanel, { props: { state: readEditorState(editor), handMode: true } })
    expect(head(wrapper, 'trap').text()).toContain('Choisis un piège')
    expect(head(wrapper, 'trap').text()).not.toContain('Brasier')
    expect(wrapper.get('.panel-traps').classes()).not.toContain('category-active')
  })

  test('un outil de base choisi n’allume aucune catégorie', () => {
    const editor = new CastleEditor()
    editor.setTool('wall')
    const wrapper = panel(editor)
    expect(wrapper.findAll('.category-active')).toHaveLength(0)
  })

  test('l’outil actif reste signalé dans le sous-menu', async () => {
    const editor = new CastleEditor()
    editor.setTool('fire')
    const wrapper = panel(editor)
    await head(wrapper, 'trap').trigger('click')
    expect(wrapper.get('[data-tool="fire"]').classes()).toContain('tool-active')
    expect(wrapper.get('[data-tool="fire"]').attributes('aria-pressed')).toBe('true')
  })
})

describe('EditorPanel : icônes', () => {
  test('chaque outil et chaque action porte une icône SVG', () => {
    const wrapper = panel()
    for (const tool of wrapper.findAll('.tool[data-tool]')) expect(tool.find('svg.icon').exists(), tool.attributes('data-tool')).toBe(true)
    for (const action of ['undo', 'redo', 'hand', 'fit', 'clear']) {
      const button = wrapper.get(`[data-action="${action}"]`)
      expect(button.find('svg.icon').exists(), action).toBe(true)
      expect(button.attributes('title')).toBeTruthy()
    }
  })

  test('les libellés des actions restent dans le DOM (masqués en CSS sur téléphone)', () => {
    expect(panel().findAll('.action-label').map((l) => l.text())).toEqual(['Annuler', 'Refaire', 'Recentrer', 'Tout effacer'])
  })
})

describe('EditorPanel : outils verrouillés par le niveau', () => {
  const lockedPanel = () => {
    const editor = new CastleEditor()
    editor.setLimits(limitsForLevel(1))
    return { editor, wrapper: panel(editor) }
  }

  test('un outil verrouillé affiche un cadenas et son niveau, et prévient par son infobulle', async () => {
    const { wrapper } = lockedPanel()
    await wrapper.get('[data-category="trap"]').trigger('click')
    const mine = wrapper.get('[data-tool="mine"]')
    expect(mine.classes()).toContain('tool-locked')
    expect(mine.attributes('aria-disabled')).toBe('true')
    expect(mine.text()).toContain('Niv. 2')
    expect(mine.attributes('title')).toBe('Niveau 2 requis')
    expect(mine.find('svg[data-icon="lock"]').exists()).toBe(true)
    const spikes = wrapper.get('[data-tool="spikes"]')
    expect(spikes.classes()).not.toContain('tool-locked')
    expect(spikes.text()).toContain('pts')
  })

  test('toucher un outil verrouillé n’envoie rien ; un outil libre l’envoie', async () => {
    const { wrapper } = lockedPanel()
    await wrapper.get('[data-category="guardian"]').trigger('click')
    await wrapper.get('[data-tool="chief"]').trigger('click')
    expect(wrapper.emitted('selectTool')).toBeUndefined()
    expect(wrapper.get('[data-tool="chief"]').text()).toContain('Niv. 5')
    await wrapper.get('[data-tool="soldier"]').trigger('click')
    expect(wrapper.emitted('selectTool')).toEqual([['soldier']])
  })

  test('sans limites de niveau, rien n’est verrouillé', () => {
    expect(panel(new CastleEditor()).findAll('.tool-locked')).toHaveLength(0)
  })
})

describe('EditorPanel : la main est l’outil de base', () => {
  const handPanel = (extra: { handMode?: boolean } = {}) => panel(new CastleEditor(), { handMode: true, ...extra })

  test('la main est le premier outil de la rangée de base', () => {
    const first = panel().get('.panel-base .tool')
    expect(first.attributes('data-action')).toBe('hand')
    expect(first.text()).toContain('Main')
  })

  test('main active : aucun autre outil ni sous-menu n’est mis en avant', () => {
    const wrapper = handPanel()
    expect(wrapper.findAll('.tool-active')).toHaveLength(1)
    expect(wrapper.get('.tool-active').attributes('data-action')).toBe('hand')
    expect(wrapper.findAll('.category-active')).toHaveLength(0)
    for (const tool of wrapper.findAll('.tool[data-tool]')) expect(tool.attributes('aria-pressed'), tool.attributes('data-tool')).toBe('false')
  })

  test('main inactive : c’est l’outil choisi qui est mis en avant, pas la main', () => {
    const editor = new CastleEditor()
    editor.setTool('barricade')
    const wrapper = panel(editor)
    expect(wrapper.get('[data-action="hand"]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('[data-tool="barricade"]').classes()).toContain('tool-active')
  })

  test('un outil de sous-menu choisi allume sa catégorie, sauf si la main est active', () => {
    const editor = new CastleEditor()
    editor.setTool('fire')
    expect(panel(editor).findAll('.category-active')).toHaveLength(1)
    expect(panel(editor, { handMode: true }).findAll('.category-active')).toHaveLength(0)
  })

  test('choisir la main envoie selectHand, rien d’autre', async () => {
    const wrapper = handPanel()
    await wrapper.get('[data-action="hand"]').trigger('click')
    expect(wrapper.emitted('selectHand')).toHaveLength(1)
    expect(wrapper.emitted('selectTool')).toBeUndefined()
  })

  test('l’aide du bouton Salle n’apparaît que si l’outil Salle est vraiment actif', () => {
    const editor = new CastleEditor()
    editor.setTool('room')
    expect(panel(editor).find('[data-test="room-hint"]').exists()).toBe(true)
    expect(panel(editor, { handMode: true }).find('[data-test="room-hint"]').exists()).toBe(false)
  })
})

describe('EditorPanel : citadelle et repli', () => {
  test('le panneau prend le thème citadelle', () => {
    expect(panel().get('.panel').classes()).toContain('themed')
  })

  test('la poignée réduit puis déplie le panneau', async () => {
    const wrapper = panel()
    const handle = wrapper.get('[data-action="collapse"]')
    expect(handle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('.panel').classes()).not.toContain('panel-collapsed')
    await handle.trigger('click')
    expect(wrapper.get('.panel').classes()).toContain('panel-collapsed')
    expect(handle.attributes('aria-expanded')).toBe('false')
    expect(handle.attributes('aria-label')).toBe('Déplier le panneau')
    await handle.trigger('click')
    expect(wrapper.get('.panel').classes()).not.toContain('panel-collapsed')
    expect(handle.attributes('aria-label')).toBe('Réduire le panneau')
  })

  test('réduit, le panneau garde le budget, les outils et « Tester » dans le DOM', async () => {
    const wrapper = panel()
    await wrapper.get('[data-action="collapse"]').trigger('click')
    for (const selector of ['.panel-budget', '.panel-base', '[data-action="test"]', '[data-action="back"], .panel-back']) expect(wrapper.find(selector).exists(), selector).toBe(true)
  })

  test('budget plein : le drapeau « Plein » apparaît et la jauge change d’état', () => {
    const editor = new CastleEditor()
    const wrapper = panel(editor)
    expect(wrapper.find('[data-test="budget-full"]').exists()).toBe(wrapper.get('.panel-budget').classes().includes('panel-budget-full'))
    const state = readEditorState(editor)
    const full = mount(EditorPanel, { props: { state: { ...state, remaining: 0, cost: state.budget }, handMode: false } })
    expect(full.get('[data-test="budget-full"]').text()).toBe('Plein')
    expect(full.get('.panel-budget').classes()).toContain('panel-budget-full')
    expect(full.get('.panel-budget-fill').attributes('style')).toContain('width: 100%')
  })

  test('l’aide explique la main puis les autres outils', () => {
    expect(panel().get('.panel-help').text()).toMatch(/Main : glisse/)
  })
})
