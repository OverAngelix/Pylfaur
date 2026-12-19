import { describe, expect, test } from 'vitest'
import { ShaderMaterial } from 'three'
import { UNIT, createRaid, emptyModularCastle, parseRoom } from '@pylfaur/sim'
import { FOG_FADE_SECONDS, FOG_SLAB_HEIGHT } from '../../client/src/scene/room-fog-view.ts'
import { buildRoomScene, disposeRoomScene, updateRoomFog, updateRoomScene } from '../../client/src/scene/room-scene.ts'

// Dans la deuxième salle (cases 9 à 15 en x) : un gardien, un piège à pointes et une barricade. Le trésor est dans la dernière salle.
function castle() {
  const rows = emptyModularCastle().rows.map((r) => r.split(''))
  rows[3]![12] = '1'
  rows[4]![11] = '^'
  rows[2]![13] = 'B'
  return parseRoom(rows.map((r) => r.join('')))
}

function setup() {
  const room = castle()
  const state = createRaid(room, 1, 'sword')
  const refs = buildRoomScene(room, 'sword')
  return { room, state, refs }
}

const show = (refs: ReturnType<typeof setup>['refs'], state: ReturnType<typeof setup>['state'], tick: number) => {
  state.tick = tick
  updateRoomScene(refs, state, state.hero, 1)
}

describe('brouillard des salles cachées', () => {
  test('un volume de brouillard par salle, sauf celle du départ qui est déjà découverte', () => {
    const { refs } = setup()
    expect(refs.fogView!.slabs.map((s) => s.slot)).toEqual([0, 1, 4, 5])
    expect(refs.fogView!.slabs.map((s) => s.mesh.visible)).toEqual([false, true, true, true])
    const slab = refs.fogView!.slabs[1]!.mesh
    // Transparent, et sans écrire la profondeur : ce qu'il y a dessous reste dessiné.
    expect(slab.material).toBeInstanceOf(ShaderMaterial)
    expect(slab.material.transparent).toBe(true)
    expect(slab.material.depthWrite).toBe(false)
    expect(slab.material.uniforms.uOpacity!.value).toBe(1)
    expect(slab.position.y).toBeCloseTo(FOG_SLAB_HEIGHT / 2)
    expect(slab.position.x).toBeCloseTo(12.5)
    expect(slab.position.z).toBeCloseTo(3.5)
    expect(refs.scene.children).toContain(slab)
  })

  test('pas de brouillard sans salles (ancien plan)', () => {
    const refs = buildRoomScene(parseRoom(['#####', '#S.T#', '#####']), 'sword')
    expect(refs.fog).toBeNull()
    expect(refs.fogView).toBeNull()
    expect(() => updateRoomFog(refs, 0, 1, false)).not.toThrow()
  })

  test('gardien, piège et barricade restent dessinés sous le brouillard (on les devine par endroits)', () => {
    const { state, refs } = setup()
    show(refs, state, 0)
    expect(refs.guardians[0]!.body.visible).toBe(true)
    expect(refs.traps[0]!.visible).toBe(true)
    expect(refs.barricades[0]!.visible).toBe(true)
  })

  test('mais le trésor, la barre de vie, l’alerte et la silhouette à travers les murs ne le sont pas', () => {
    const { state, refs } = setup()
    // Gardien tout près du héros, de l'autre côté de la porte : la silhouette le montrerait à travers les murs.
    state.guardians[0]!.x = 9 * UNIT + UNIT / 2
    state.guardians[0]!.alerted = true
    state.hero.x = 7 * UNIT + UNIT / 2
    state.hero.y = 3 * UNIT + UNIT / 2
    show(refs, state, 0)
    expect(refs.guardians[0]!.barBack.visible).toBe(false)
    expect(refs.guardians[0]!.barFill.visible).toBe(false)
    expect(refs.guardians[0]!.alert.visible).toBe(false)
    expect(refs.guardians[0]!.xray).toBe(false)
    expect(refs.treasure.visible).toBe(false)
  })

  test('barre de vie, alerte, silhouette et trésor reviennent quand la salle est découverte', () => {
    const { state, refs } = setup()
    state.guardians[0]!.x = 9 * UNIT + UNIT / 2
    state.guardians[0]!.alerted = true
    state.hero.x = 7 * UNIT + UNIT / 2
    state.hero.y = 3 * UNIT + UNIT / 2
    refs.fog!.visit(12, 3, 7)
    show(refs, state, 7)
    expect(refs.guardians[0]!.barBack.visible).toBe(true)
    expect(refs.guardians[0]!.alert.visible).toBe(true)
    expect(refs.guardians[0]!.xray).toBe(true)
    // Le trésor est dans une autre salle : il reste caché.
    expect(refs.treasure.visible).toBe(false)
  })

  test('le gardien qui sort dans une salle découverte, ou sur une porte, est dessiné', () => {
    const { state, refs } = setup()
    // Sur la porte entre les deux premières salles : jamais sous un bloc noir.
    state.guardians[0]!.x = 8 * UNIT + UNIT / 2
    state.guardians[0]!.y = 3 * UNIT + UNIT / 2
    show(refs, state, 0)
    expect(refs.guardians[0]!.body.visible).toBe(true)
  })

  test('le bloc s’efface en fondu, puis disparaît', () => {
    const { refs } = setup()
    const slab = refs.fogView!.slabs[1]!.mesh
    refs.fog!.visit(12, 3, 7)
    updateRoomFog(refs, 7, FOG_FADE_SECONDS / 2, false)
    expect(slab.visible).toBe(true)
    expect(refs.fogView!.slabs[1]!.opacity).toBeCloseTo(0.5)
    expect(slab.material.uniforms.uOpacity!.value).toBeCloseTo(0.5)
    updateRoomFog(refs, 8, FOG_FADE_SECONDS, false)
    expect(slab.visible).toBe(false)
  })

  test('le fondu est quasi immédiat : un ennemi ou un piège de la salle peut déjà agir', () => {
    expect(FOG_FADE_SECONDS).toBeLessThanOrEqual(0.2)
  })

  test('en pause (0 seconde) le fondu et le mouvement du brouillard ne bougent pas', () => {
    const { refs } = setup()
    const slab = refs.fogView!.slabs[1]!.mesh
    refs.fog!.visit(12, 3, 7)
    updateRoomFog(refs, 7, 0, false)
    expect(slab.visible).toBe(true)
    expect(refs.fogView!.slabs[1]!.opacity).toBe(1)
    expect(refs.fogView!.time).toBe(0)
  })

  test('le brouillard dérive avec le temps, sauf avec « Animations réduites »', () => {
    const { refs } = setup()
    const slab = refs.fogView!.slabs[1]!.mesh
    updateRoomFog(refs, 0, 0.5, false)
    expect(slab.material.uniforms.uTime!.value).toBeCloseTo(0.5)
    updateRoomFog(refs, 0, 0.5, true)
    expect(slab.material.uniforms.uTime!.value).toBeCloseTo(0.5)
  })

  test('« Animations réduites » : le bloc disparaît d’un coup', () => {
    const { refs } = setup()
    const slab = refs.fogView!.slabs[1]!.mesh
    refs.fog!.visit(12, 3, 7)
    updateRoomFog(refs, 7, 0, true)
    expect(slab.visible).toBe(false)
  })

  test('un replay qui recule recouvre la salle d’un coup', () => {
    const { refs } = setup()
    const slab = refs.fogView!.slabs[1]!.mesh
    refs.fog!.visit(12, 3, 50)
    updateRoomFog(refs, 50, 10, false)
    expect(slab.visible).toBe(false)
    updateRoomFog(refs, 20, 0, false)
    expect(slab.visible).toBe(true)
    expect(refs.fogView!.slabs[1]!.opacity).toBe(1)
  })

  test('la vue d’ensemble (showAll) efface tous les blocs', () => {
    const { refs } = setup()
    refs.fog!.showAll = true
    updateRoomFog(refs, 0, 0, true)
    expect(refs.fogView!.slabs.every((s) => !s.mesh.visible)).toBe(true)
  })

  test('disposeRoomScene libère aussi les blocs', () => {
    const { refs } = setup()
    const slab = refs.fogView!.slabs[1]!.mesh
    let freed = 0
    slab.geometry.addEventListener('dispose', () => freed++)
    slab.material.addEventListener('dispose', () => freed++)
    disposeRoomScene(refs)
    expect(freed).toBe(2)
  })
})
