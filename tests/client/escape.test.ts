import { afterEach, describe, expect, test } from 'vitest'
import { shouldHandleEscape } from '../../client/src/input/escape.ts'
import { BACK_TARGET } from '../../client/src/navigation.ts'
import { abandonNote } from '../../client/src/ui/abandon-note.ts'
import { controlsHint } from '../../client/src/ui/controls-hint.ts'

const press = (init: KeyboardEventInit = {}, target: EventTarget = document.body) => {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('shouldHandleEscape', () => {
  test('Échap seul, sans fenêtre ouverte : oui', () => {
    expect(shouldHandleEscape(press())).toBe(true)
  })

  test('une autre touche, une combinaison ou une répétition : non', () => {
    expect(shouldHandleEscape(press({ key: 'a' }))).toBe(false)
    expect(shouldHandleEscape(press({ ctrlKey: true }))).toBe(false)
    expect(shouldHandleEscape(press({ shiftKey: true }))).toBe(false)
    expect(shouldHandleEscape(press({ repeat: true }))).toBe(false)
  })

  test('une fenêtre modale ouverte garde la touche pour elle', () => {
    document.body.innerHTML = '<div role="dialog"></div>'
    expect(shouldHandleEscape(press())).toBe(false)
  })

  test('déjà utilisée par un autre (preventDefault) : non', () => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    event.preventDefault()
    expect(shouldHandleEscape(event)).toBe(false)
  })

  test('dans un champ de saisie : non', () => {
    document.body.innerHTML = '<input id="champ" />'
    const input = document.getElementById('champ')!
    expect(shouldHandleEscape(press({}, input))).toBe(false)
  })
})

describe('Échap : écran précédent', () => {
  test('chaque écran secondaire revient au menu, l’arbre à « Mes héros », le replay au journal', () => {
    for (const screen of ['list', 'journal', 'hero', 'settings', 'workshop', 'admin', 'achievements'] as const) expect(BACK_TARGET[screen]).toBe('menu')
    expect(BACK_TARGET.talents).toBe('hero')
    expect(BACK_TARGET.replay).toBe('journal')
  })

  test('le menu, le raid et l’éditeur n’ont pas de cible : ils gèrent la touche eux-mêmes', () => {
    for (const screen of ['menu', 'raid-other', 'test', 'editor'] as const) expect(BACK_TARGET[screen]).toBeUndefined()
  })
})

describe('abandonNote', () => {
  test('annonce la défaite, les trophées perdus et le quota', () => {
    const text = abandonNote(120)
    expect(text).toContain('défaite')
    expect(text).toContain('−10 trophées')
    expect(text).toContain('quota')
  })

  test('on ne perd pas plus de trophées qu’on n’en a', () => {
    expect(abandonNote(4)).toContain('−4 trophées')
    expect(abandonNote(1)).toContain('−1 trophée)')
    expect(abandonNote(0)).toContain('aucun trophée à perdre')
  })
})

describe('controlsHint', () => {
  test('sur PC : déplacement, attaque et trois compétences, avec les touches réglées', () => {
    const rows = controlsHint({ attack: { code: 'KeyF', label: 'F' } }, false)
    expect(rows.map((r) => r.label)).toEqual(['Se déplacer', 'Attaquer', 'Compétences'])
    expect(rows[1]!.keys).toEqual(['F'])
    expect(rows[2]!.keys).toEqual(['1', '2', '3'])
  })

  test('au tactile : pas de liste, le joystick et les boutons se voient', () => {
    expect(controlsHint({}, true)).toEqual([])
  })

  test('ne dit rien de l’emplacement du trésor', () => {
    expect(JSON.stringify(controlsHint({}, false)).toLowerCase()).not.toMatch(/tr[ée]sor|direction/)
  })
})
