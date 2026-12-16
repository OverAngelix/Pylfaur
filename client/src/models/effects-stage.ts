import { PerspectiveCamera, WebGLRenderer } from 'three'
import { TICK_RATE } from '@pylfaur/sim'
import { RaidAudio } from '../audio/raid-audio.ts'
import { getSoundPlayer } from '../audio/sound-player.ts'
import { FixedStepClock } from '../game/loop.ts'
import { fitCamera } from '../scene/camera.ts'
import { RaidEffects } from '../scene/effects.ts'
import { modelSet, preloadModels } from '../scene/game-models.ts'
import { heroModel, loadHero } from '../scene/hero-models.ts'
import { buildRoomScene, disposeRoomScene, updateRoomScene } from '../scene/room-scene.ts'
import type { SceneRefs } from '../scene/room-scene.ts'
import { getSettings } from '../settings.ts'
import { DemoRun } from './effect-demos.ts'
import type { EffectDemo } from './effect-demos.ts'

// La scène de la page des effets : la même que celle d'un raid, où l'on rejoue un petit raid scripté.
export class EffectsStage {
  private readonly renderer: WebGLRenderer
  private readonly camera = new PerspectiveCamera(40, 1, 0.1, 200)
  private readonly clock = new FixedStepClock(1000 / TICK_RATE)
  private current: { run: DemoRun; refs: SceneRefs; effects: RaidEffects } | null = null
  private asked = 0
  private frameId = 0
  private last = performance.now()
  private disposed = false
  private readonly audio: RaidAudio
  private readonly stopListening: () => void

  constructor(private readonly container: HTMLElement) {
    // Lève une erreur si WebGL est indisponible : la page l'affiche.
    this.renderer = new WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    container.append(this.renderer.domElement)
    window.addEventListener('resize', this.resize)
    // Les mêmes sons que dans un raid ; le navigateur ne les autorise qu'après un premier clic ou appui.
    const sounds = getSoundPlayer()
    this.stopListening = sounds.listenForGesture()
    this.audio = new RaidAudio({ sounds, settings: getSettings() })
    this.frameId = requestAnimationFrame(this.frame)
  }

  // Charge ce qu'il faut puis lance l'effet ; le dernier demandé l'emporte.
  async play(demo: EffectDemo): Promise<void> {
    const asked = ++this.asked
    await Promise.all([preloadModels(), loadHero(demo.hero)])
    if (this.disposed || asked !== this.asked) return
    this.clear()
    const run = new DemoRun(demo)
    const refs = buildRoomScene(run.room, demo.hero, modelSet(), heroModel(demo.hero))
    this.current = { run, refs, effects: new RaidEffects(this.container, refs, { reducedMotion: () => false }) }
    this.clock.reset()
    this.resize()
  }

  private readonly frame = (now: number): void => {
    if (this.disposed) return
    const delta = now - this.last
    this.last = now
    const current = this.current
    if (current) {
      const { run, refs, effects } = current
      let alpha = 1
      if (!run.done) {
        const advance = this.clock.advance(delta)
        for (let i = 0; i < advance.steps && !run.done; i++) {
          const events = run.tick()
          this.audio.handle(events, run.state.hero)
          effects.handle(events, run.state)
        }
        alpha = advance.alpha
      }
      updateRoomScene(refs, run.state, run.previous, alpha, delta / 1000)
      effects.update(delta, this.camera)
      effects.shaken(this.camera, () => this.renderer.render(refs.scene, this.camera))
    }
    this.frameId = requestAnimationFrame(this.frame)
  }

  private readonly resize = (): void => {
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(width, height)
    if (this.current) fitCamera(this.camera, this.current.run.room, width / height, 56)
  }

  private clear(): void {
    if (!this.current) return
    this.current.effects.dispose()
    disposeRoomScene(this.current.refs)
    this.current = null
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    window.removeEventListener('resize', this.resize)
    this.stopListening()
    this.clear()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}
