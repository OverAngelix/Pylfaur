import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ReplayControls, clockText } from '../../client/src/ui/replay-controls.ts'
import type { ReplayControlsOptions } from '../../client/src/ui/replay-controls.ts'

let parent: HTMLElement
beforeEach(() => {
  parent = document.createElement('div')
  document.body.append(parent)
})
afterEach(() => parent.remove())

function make(extra: Partial<ReplayControlsOptions> = {}) {
  const options = {
    title: 'Ton raid contre Alice', duration: 900, allowOverview: true,
    onToggle: vi.fn(), onRestart: vi.fn(), onSpeed: vi.fn(), onSeek: vi.fn(), onOverview: vi.fn(), ...extra,
  }
  return { controls: new ReplayControls(parent, options), options }
}
const get = <T extends HTMLElement = HTMLButtonElement>(selector: string) => parent.querySelector(selector) as T

describe('ReplayControls', () => {
  test('temps écoulé et durée en m:ss', () => {
    expect(clockText(0)).toBe('0:00')
    expect(clockText(29)).toBe('0:00')
    expect(clockText(30 * 75)).toBe('1:15')
    const { controls } = make()
    controls.update({ tick: 450, playing: true, speed: 1, overview: false })
    expect(get('.replay-time').textContent).toBe('0:15 / 0:30')
    expect(get<HTMLInputElement>('.replay-range').value).toBe('450')
  })

  test('les boutons appellent les actions', () => {
    const { options } = make()
    get('.replay-play').click()
    get('.replay-restart').click()
    get('[data-speed="4"]').click()
    expect(options.onToggle).toHaveBeenCalledOnce()
    expect(options.onRestart).toHaveBeenCalledOnce()
    expect(options.onSpeed).toHaveBeenCalledWith(4)
  })

  test('lecture ou pause, vitesse choisie et vue d’ensemble sont indiquées', () => {
    const { controls, options } = make()
    expect(get('.replay-play').getAttribute('aria-label')).toBe('Pause')
    controls.update({ tick: 0, playing: false, speed: 2, overview: false })
    expect(get('.replay-play').getAttribute('aria-label')).toBe('Lecture')
    expect(get('[data-speed="2"]').getAttribute('aria-pressed')).toBe('true')
    expect(get('[data-speed="1"]').getAttribute('aria-pressed')).toBe('false')
    get('.replay-camera').click()
    expect(options.onOverview).toHaveBeenLastCalledWith(true)
    controls.update({ tick: 0, playing: false, speed: 2, overview: true })
    expect(get('.replay-camera').getAttribute('aria-label')).toBe('Suivre le héros')
    get('.replay-camera').click()
    expect(options.onOverview).toHaveBeenLastCalledWith(false)
  })

  test('sans droit à la vue d’ensemble, pas de bouton de caméra', () => {
    make({ allowOverview: false })
    expect(parent.querySelector('.replay-camera')).toBeNull()
  })

  test('tenir la barre : elle demande la position et la lecture ne la déplace pas', () => {
    const { controls, options } = make()
    const range = get<HTMLInputElement>('.replay-range')
    range.dispatchEvent(new Event('pointerdown'))
    expect(controls.scrubbing).toBe(true)
    range.value = '300'
    range.dispatchEvent(new Event('input'))
    expect(options.onSeek).toHaveBeenCalledWith(300)
    controls.update({ tick: 10, playing: true, speed: 1, overview: false })
    expect(range.value).toBe('300')
    range.dispatchEvent(new Event('pointerup'))
    expect(controls.scrubbing).toBe(false)
  })

  test('issue du raid affichée puis effacée ; dispose retire la barre', () => {
    const { controls } = make()
    expect(get('.replay-result').hidden).toBe(true)
    controls.setResult('Trésor atteint', 'good')
    expect(get('.replay-result').textContent).toBe('Trésor atteint')
    expect(get('.replay-result').dataset.tone).toBe('good')
    controls.setResult(null)
    expect(get('.replay-result').hidden).toBe(true)
    controls.dispose()
    expect(parent.children).toHaveLength(0)
  })
})
