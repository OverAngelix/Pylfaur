import { WebGLRenderer } from 'three'
import { DEFAULT_HERO } from '@pylfaur/sim'
import type { RaidResult, Room } from '@pylfaur/sim'
import { RaidAudio } from '../audio/raid-audio.ts'
import { getSoundPlayer } from '../audio/sound-player.ts'
import type { SoundOutput } from '../audio/sound-player.ts'
import type { RaidReplay } from '../replay-api.ts'
import { createCamera, fitFollowCamera, fitOverviewCamera, followHero } from '../scene/camera.ts'
import { RaidEffects, motionReduced } from '../scene/effects.ts'
import { modelSet } from '../scene/game-models.ts'
import { heroModel, loadHero } from '../scene/hero-models.ts'
import { attachHeroModel, buildRoomScene, disposeRoomScene, updateRoomFog, updateRoomScene } from '../scene/room-scene.ts'
import { Silhouettes } from '../scene/silhouette.ts'
import { getSettings } from '../settings.ts'
import { Hud } from '../ui/hud.ts'
import { ReplayControls } from '../ui/replay-controls.ts'
import { ReplayPlayback } from './replay-playback.ts'

export function replayTitle(raid: Pick<RaidReplay, 'role' | 'attacker' | 'target'>): string {
  return raid.role === 'attacker' ? `Ton raid contre ${raid.target}` : `Raid de ${raid.attacker} contre ton château`
}

export function replayOutcome(role: RaidReplay['role'], status: RaidResult['status']): { text: string; tone: 'good' | 'bad' } {
  if (role === 'attacker') {
    if (status === 'won') return { text: 'Trésor atteint', tone: 'good' }
    return { text: status === 'dead' ? 'Ton héros est tombé' : 'Temps écoulé', tone: 'bad' }
  }
  if (status === 'won') return { text: 'Ton trésor a été pillé', tone: 'bad' }
  return { text: status === 'dead' ? 'L’attaquant est tombé' : 'Temps écoulé : ton château a tenu', tone: 'good' }
}

export interface ReplayViewerOptions {
  room: Room
  raid: RaidReplay
  // Sortie sonore ; par défaut celle de l'application.
  onFinished?: () => void
  sounds?: SoundOutput
}

// Visionnage d'un raid : la même scène qu'en jeu, pilotée par le replay au lieu des commandes.
// `stage` reçoit le rendu et le HUD, `bar` la barre de lecture. Tout ce qu'il crée est retiré par dispose().
export class ReplayViewer {
  private readonly renderer: WebGLRenderer
  private readonly refs
  private readonly camera
  private cameraOffset
  private readonly fog: HTMLElement
  private readonly hud: Hud
  private readonly controls: ReplayControls
  private readonly playback: ReplayPlayback
  private readonly audio: RaidAudio
  private readonly effects: RaidEffects
  private readonly silhouettes = new Silhouettes()
  private drawnTick = 0
  private overview = false
  private frameId = 0
  private last = performance.now()
  private disposed = false

  constructor(
    private readonly stage: HTMLElement,
    bar: HTMLElement,
    private readonly options: ReplayViewerOptions,
  ) {
    const { room, raid } = options
    this.playback = new ReplayPlayback(room, raid.replay, raid.result.ticks)
    // Sans vibration : on regarde, on ne joue pas.
    this.audio = new RaidAudio({ sounds: options.sounds ?? getSoundPlayer(), settings: getSettings() })
    // Lève une erreur si WebGL est indisponible : l'écran appelant l'affiche.
    this.renderer = new WebGLRenderer({ antialias: true, stencil: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    stage.append(this.renderer.domElement)

    const hero = raid.replay.hero ?? DEFAULT_HERO
    this.refs = buildRoomScene(room, hero, modelSet(), heroModel(hero))
    this.playback.fog = this.refs.fog
    // Un replay peut montrer une autre classe que la mienne : son modèle se charge ici, le cylindre joue en attendant.
    if (!this.refs.heroView) {
      void loadHero(hero).then((model) => {
        if (model && !this.disposed) attachHeroModel(this.refs, model)
      })
    }
    const follow = createCamera(this.aspect())
    this.camera = follow.camera
    this.cameraOffset = follow.offset
    this.fog = document.createElement('div')
    this.fog.className = 'fog-of-war'
    stage.append(this.fog)
    this.effects = new RaidEffects(stage, this.refs, { reducedMotion: () => motionReduced(getSettings()) })
    this.hud = new Hud(stage)
    this.controls = new ReplayControls(bar, {
      title: replayTitle(raid),
      duration: this.playback.duration,
      allowOverview: raid.role === 'defender',
      onToggle: () => this.playback.toggle(),
      onRestart: () => this.playback.restart(),
      onSpeed: (speed) => (this.playback.speed = speed),
      onSeek: (tick) => this.playback.seek(tick),
      onOverview: (overview) => this.setOverview(overview),
    })
    window.addEventListener('resize', this.resize)
    // Après la barre de lecture : elle prend sa place en bas avant qu'on mesure la scène.
    this.resize()
    this.draw()
    this.frameId = requestAnimationFrame(this.frame)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    window.removeEventListener('resize', this.resize)
    this.controls.dispose()
    this.hud.dispose()
    this.effects.dispose()
    this.silhouettes.dispose()
    this.fog.remove()
    disposeRoomScene(this.refs)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private aspect(): number {
    return Math.max(1, this.stage.clientWidth) / Math.max(1, this.stage.clientHeight)
  }

  private setOverview(overview: boolean): void {
    this.overview = overview
    this.fog.hidden = overview
    // La vue d'ensemble du défenseur montre tout le château : pas de bloc noir.
    if (this.refs.fog) this.refs.fog.showAll = overview
    this.fitView()
  }

  private fitView(): void {
    if (this.overview) fitOverviewCamera(this.camera, this.options.room, this.aspect())
    else this.cameraOffset = fitFollowCamera(this.camera, this.aspect())
  }

  private readonly resize = (): void => {
    this.renderer.setSize(Math.max(1, this.stage.clientWidth), Math.max(1, this.stage.clientHeight))
    this.camera.aspect = this.aspect()
    this.fitView()
  }

  private draw(delta = 0): void {
    const { state, prevHero, alpha, playing, speed, finished } = this.playback
    // Retour en arrière : les effets en cours (héros à terre compris) n'ont plus lieu d'être.
    if (state.tick < this.drawnTick) this.effects.reset()
    this.drawnTick = state.tick
    // En pause, les animations se figent ; elles suivent la vitesse de lecture.
    const seconds = playing || finished ? (delta * speed) / 1000 : 0
    updateRoomScene(this.refs, state, prevHero, alpha, seconds)
    updateRoomFog(this.refs, state.tick, seconds, motionReduced(getSettings()))
    this.hud.update(state)
    this.controls.update({ tick: state.tick, playing, speed, overview: this.overview })
    this.showOutcome(finished)
    if (!this.overview) followHero(this.camera, this.cameraOffset, this.refs.hero.position.x, this.refs.hero.position.z)
    // En pause, les effets se figent aussi ; à la fin du raid, ils vont jusqu'au bout.
    this.effects.update(playing || finished ? delta * speed : 0, this.camera)
    this.effects.shaken(this.camera, () => {
      this.renderer.render(this.refs.scene, this.camera)
      this.silhouettes.render(this.renderer, this.refs.scene, this.camera)
    })
  }

  private reported = false

  private showOutcome(finished: boolean): void {
    if (!finished) {
      this.controls.setResult(null)
      return
    }
    const { raid } = this.options
    // Le serveur a validé ce replay avec son code : un écart ici veut dire que cette page est d'une autre version.
    if (this.playback.hash !== raid.result.hash) {
      this.controls.setResult('Ce replay ne correspond pas au raid enregistré : recharge la page.', 'bad')
      return
    }
    if (!this.reported && raid.role === 'defender') {
      this.reported = true
      this.options.onFinished?.()
    }
    const outcome = replayOutcome(raid.role, raid.result.status)
    this.controls.setResult(outcome.text, outcome.tone)
  }

  private readonly frame = (now: number): void => {
    if (this.disposed) return
    const delta = now - this.last
    this.last = now
    if (!this.controls.scrubbing) {
      this.playback.advance(delta, (events) => {
        this.audio.handle(events, this.playback.state.hero)
        // Pas d'arrêt sur image en replay : la barre de lecture garde son rythme.
        this.effects.handle(events, this.playback.state)
      })
    }
    this.draw(delta)
    this.frameId = requestAnimationFrame(this.frame)
  }
}
