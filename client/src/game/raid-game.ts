import { WebGLRenderer } from 'three'
import { DEFAULT_HERO, TICK_RATE } from '@pylfaur/sim'
import type { HeroBuild, HeroId, RaidInput, RaidResult, Replay, Room } from '@pylfaur/sim'
import { ApiError } from '../api.ts'
import type { Settlement } from '../api.ts'
import { RaidAudio, browserVibrate } from '../audio/raid-audio.ts'
import { getSoundPlayer } from '../audio/sound-player.ts'
import type { SoundOutput } from '../audio/sound-player.ts'
import type { VerifyResponse } from '../api.ts'
import { isTouchPrimary } from '../input/pointer.ts'
import { combineInputs, TouchControls } from '../input/joystick.ts'
import { KeyboardInput } from '../input/keyboard.ts'
import { createCamera, fitFollowCamera, followHero } from '../scene/camera.ts'
import { RaidEffects, motionReduced } from '../scene/effects.ts'
import { modelSet } from '../scene/game-models.ts'
import { heroModel, loadHero } from '../scene/hero-models.ts'
import { AttackMarker } from '../scene/attack-marker.ts'
import { attachHeroModel, buildRoomScene, disposeRoomScene, updateRoomFog, updateRoomScene } from '../scene/room-scene.ts'
import type { SettingsStore } from '../settings.ts'
import { FpsCounter } from '../ui/fps.ts'
import { Hud, settlementText } from '../ui/hud.ts'
import { Silhouettes } from '../scene/silhouette.ts'
import { controlsHint } from '../ui/controls-hint.ts'
import { hurtCause, verdictCause } from './death-cause.ts'
import type { HurtCause } from './death-cause.ts'
import { SkillBar } from '../ui/skill-bar.ts'
import { FixedStepClock } from './loop.ts'
import { raidEvents, snapshotRaid } from './raid-events.ts'
import { RaidSession } from './session.ts'

// Action proposée après une victoire (ex. publier le château testé). `run` rend le message à afficher.
export interface RaidAction {
  label: string
  run: (session: RaidSession) => Promise<{ ok: boolean; message: string }>
}

export interface RaidGameOptions {
  room: Room
  // Héros joué (celui du serveur pour un raid sur un château) ; l'épéiste par défaut.
  hero?: HeroId
  // Compétences choisies et talents du héros (ceux du serveur pour un raid sur un château) ; ceux de base par défaut.
  build?: HeroBuild
  settings: SettingsStore
  // Sortie sonore ; par défaut celle de l'application.
  sounds?: SoundOutput
  // Graine de chaque raid (le client la tire au hasard ; ?seed=… la fixe pour déboguer).
  seed: () => number
  // Vérification par le serveur à la fin du raid. Sans elle, le verdict ne mentionne pas de vérification
  // (test d'un château non publié : il sera vérifié à la publication).
  verify?: (replay: Replay, claimed: RaidResult) => Promise<VerifyResponse>
  exitLabel: string
  // Faux pour un raid dont la graine vient du serveur : pas de bouton « Rejouer ».
  replayable?: boolean
  action?: RaidAction
  onExit: () => void
  onFinished?: (session: RaidSession) => void
  // Raid réglé par le serveur : revoir ce raid, ou retenter le même château (proposé après un échec). Absents : pas de bouton.
  onWatch?: () => void
  onRetry?: () => void
}

// Le butin se compte sous les yeux du joueur, une fois le verdict apparu (voir le délai dans raid.css).
export const LOOT_COUNT_DELAY_MS = 1800
export const LOOT_COUNT_MS = 900

// Un raid jouable : rendu, entrées, boucle à pas fixe, interface. Tout ce qu'il crée est retiré par dispose().
export class RaidGame {
  private readonly renderer: WebGLRenderer
  private readonly refs
  private readonly camera
  private cameraOffset
  private readonly fog: HTMLElement
  private readonly hud: Hud
  private readonly skills: SkillBar
  private readonly fps: FpsCounter
  private readonly audio: RaidAudio
  private readonly effects: RaidEffects
  private readonly attackMarker: AttackMarker
  private readonly silhouettes = new Silhouettes()
  // Arrêt sur image restant à l'impact, et interpolation gardée pendant ce temps.
  private freezeMs = 0
  private alpha = 1
  private counting: { settlement: Settlement; elapsed: number } | null = null
  private readonly keyboard: KeyboardInput
  private readonly touch: TouchControls
  private readonly clock = new FixedStepClock(1000 / TICK_RATE)
  private readonly unsubscribeSettings: () => void
  private session: RaidSession
  private started = false
  private verdictShown = false
  private paused = false
  // D'où est venu le dernier coup reçu (estimé), pour dire à la fin ce qui a arrêté le héros.
  private lastHurt: HurtCause | null = null
  private frameId = 0
  private last = performance.now()
  private disposed = false

  constructor(
    private readonly container: HTMLElement,
    private readonly options: RaidGameOptions,
  ) {
    // Lève une erreur si WebGL est indisponible : l'écran appelant l'affiche.
    this.renderer = new WebGLRenderer({ antialias: true, stencil: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    container.append(this.renderer.domElement)

    const hero = options.hero ?? DEFAULT_HERO
    this.refs = buildRoomScene(options.room, hero, modelSet(), heroModel(hero))
    this.attackMarker = new AttackMarker(this.refs.scene)
    // Héros pas encore chargé : le cylindre joue en attendant, remplacé dès que le modèle arrive.
    if (!this.refs.heroView) {
      void loadHero(hero).then((model) => {
        if (model && !this.disposed) attachHeroModel(this.refs, model)
      })
    }
    const follow = createCamera(this.aspect())
    this.camera = follow.camera
    this.cameraOffset = follow.offset
    // Voile sur les bords de l'écran : ce qui est loin du héros se perd dans l'ombre (sous l'interface, au-dessus de la scène).
    this.fog = document.createElement('div')
    this.fog.className = 'fog-of-war'
    container.append(this.fog)
    // Sous l'interface : les flashs ne doivent pas masquer le HUD.
    this.effects = new RaidEffects(container, this.refs, { reducedMotion: () => motionReduced(options.settings) })
    this.hud = new Hud(container, options.exitLabel)
    this.hud.setReplayVisible(options.replayable !== false)
    this.fps = new FpsCounter(container)
    this.skills = new SkillBar(container, options.hero ?? DEFAULT_HERO, options.settings.get().bindings)
    this.keyboard = new KeyboardInput(window, options.settings.get().bindings)
    this.touch = new TouchControls(container)
    this.session = new RaidSession(options.room, options.seed(), options.hero, options.build)
    this.audio = new RaidAudio({ sounds: options.sounds ?? getSoundPlayer(), settings: options.settings, vibrate: browserVibrate() })

    this.fps.setVisible(options.settings.get().showFps)
    this.unsubscribeSettings = options.settings.subscribe((s) => this.fps.setVisible(s.showFps))
    this.hud.onReplay(() => this.startNewRaid())
    this.hud.onExit(() => options.onExit())
    this.hud.onAction(() => this.runAction())
    this.hud.onWatch(() => options.onWatch?.())
    this.hud.onRetry(() => options.onRetry?.())
    window.addEventListener('resize', this.resize)
    this.resize()
    this.startNewRaid()
    this.frameId = requestAnimationFrame(this.frame)
  }

  // Le raid est-il terminé (verdict affiché) ? Quitter ne coûte alors plus rien.
  get finished(): boolean {
    return this.session.finished
  }

  // Met la simulation en pause (fenêtre de confirmation ouverte) : rien n'avance, le premier geste ne lance pas le raid.
  setPaused(paused: boolean): void {
    this.paused = paused
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    window.removeEventListener('resize', this.resize)
    this.unsubscribeSettings()
    this.keyboard.dispose()
    this.touch.dispose()
    this.skills.dispose()
    this.hud.dispose()
    this.fps.dispose()
    this.effects.dispose()
    this.silhouettes.dispose()
    this.attackMarker.dispose()
    this.fog.remove()
    disposeRoomScene(this.refs)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private aspect(): number {
    return Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight)
  }

  private readonly resize = (): void => {
    this.renderer.setSize(Math.max(1, this.container.clientWidth), Math.max(1, this.container.clientHeight))
    this.camera.aspect = this.aspect()
    this.cameraOffset = fitFollowCamera(this.camera, this.aspect())
  }

  private startNewRaid(): void {
    this.session = new RaidSession(this.options.room, this.options.seed(), this.options.hero, this.options.build)
    this.started = false
    this.verdictShown = false
    this.lastHurt = null
    this.freezeMs = 0
    this.alpha = 1
    this.counting = null
    this.effects.reset()
    this.refs.fog?.reset()
    this.clock.reset()
    this.hud.hideVerdict()
    const touch = isTouchPrimary() || document.body.classList.contains('force-touch')
    this.hud.setHint('Déplace-toi pour commencer', controlsHint(this.options.settings.get().bindings, touch))
  }

  private onFinished(finished: RaidSession): void {
    const claimed = finished.claimedResult()
    if (!claimed || finished.state.status === 'running') return
    this.hud.showVerdict(finished.state.status, finished.state, verdictCause(finished.state.status, finished.state.heroId, this.lastHurt))
    if (this.options.action && finished.state.status === 'won') this.hud.setAction(this.options.action.label)
    this.options.onFinished?.(finished)
    const verify = this.options.verify
    if (!verify) return

    this.hud.setVerification({ kind: 'pending' })
    verify(finished.replay(), claimed)
      .then((answer) => {
        if (this.session !== finished || this.disposed) return
        this.hud.setVerification({ kind: answer.match ? 'match' : 'mismatch' })
        if (answer.settlement) {
          this.showSettlement(answer.settlement)
          this.hud.setFollowUps({
            watch: !!this.options.onWatch,
            retry: !!this.options.onRetry && finished.state.status !== 'won' && answer.canRetry === true,
          })
        }
      })
      .catch((error: unknown) => {
        if (this.session !== finished || this.disposed) return
        this.hud.setVerification({ kind: 'error', message: error instanceof ApiError ? error.message : 'erreur inconnue' })
      })
  }

  private showSettlement(settlement: Settlement): void {
    if (settlement.loot > 0 && !motionReduced(this.options.settings)) this.counting = { settlement, elapsed: 0 }
    this.hud.setSettlement(settlementText(this.counting ? { ...settlement, loot: 1, wood: 0, stone: 0 } : settlement))
  }

  private countLoot(delta: number): void {
    if (!this.counting) return
    this.counting.elapsed += delta
    const { settlement, elapsed } = this.counting
    const t = Math.max(0, Math.min(1, (elapsed - LOOT_COUNT_DELAY_MS) / LOOT_COUNT_MS))
    this.hud.setSettlement(
      settlementText({ ...settlement, loot: Math.max(1, Math.round(settlement.loot * t)), wood: Math.round(settlement.wood * t), stone: Math.round(settlement.stone * t) }),
    )
    if (t === 1) this.counting = null
  }

  private runAction(): void {
    const action = this.options.action
    const current = this.session
    if (!action || !current.finished) return
    this.hud.setActionDisabled(true)
    this.hud.setActionResult({ kind: 'pending', text: 'En cours…' })
    action
      .run(current)
      .then(({ ok, message }) => {
        if (this.session !== current || this.disposed) return
        this.hud.setActionResult({ kind: ok ? 'ok' : 'error', text: message })
        // Réussi : on ne propose pas de refaire. Échoué : on laisse réessayer.
        this.hud.setActionDisabled(ok)
      })
      .catch((error: unknown) => {
        if (this.session !== current || this.disposed) return
        this.hud.setActionResult({ kind: 'error', text: error instanceof Error ? error.message : 'Erreur inconnue' })
        this.hud.setActionDisabled(false)
      })
  }

  private tick(input: RaidInput): void {
    const before = snapshotRaid(this.session.state)
    this.session.tick(input)
    const events = raidEvents(before, this.session.state)
    if (events.some((e) => e.kind === 'hurt')) this.lastHurt = hurtCause(this.session.state) ?? this.lastHurt
    this.audio.handle(events, this.session.state.hero)
    this.freezeMs = Math.max(this.freezeMs, this.effects.handle(events, this.session.state))
  }

  private readonly frame = (now: number): void => {
    if (this.disposed) return
    const delta = now - this.last
    this.last = now
    const touch = this.touch.read()
    const input = combineInputs(this.keyboard.read(), { ...touch, attack: touch.attack || this.skills.readAttack(), skill: this.skills.read() })

    // Le raid ne démarre qu'au premier geste : la simulation compte en ticks, pas en temps réel.
    if (!this.paused && !this.started && (input.mx !== 0 || input.my !== 0 || input.attack || input.skill)) {
      this.started = true
      this.clock.reset()
      this.hud.setHint(null)
    }

    let alpha = 1
    // Temps des animations : figé pendant un arrêt sur image, comme le reste.
    let seconds = delta / 1000
    if (this.paused) {
      // En pause : les animations s'arrêtent aussi.
      seconds = 0
      alpha = this.alpha
    } else if (this.started && !this.session.finished && this.freezeMs > 0) {
      // La simulation compte en ticks : un arrêt sur image ne coûte rien au chronomètre du raid.
      this.freezeMs -= delta
      alpha = this.alpha
      seconds = 0
    } else if (this.started && !this.session.finished) {
      const advance = this.clock.advance(delta)
      for (let i = 0; i < advance.steps; i++) this.tick(input)
      // Un appui trop bref pour avoir croisé un tick de simulation est gardé jusqu'au prochain : il compte une fois.
      if (advance.steps > 0) {
        this.keyboard.acknowledge()
        this.skills.acknowledge()
      }
      alpha = this.session.finished ? 1 : advance.alpha
    }

    this.alpha = alpha
    updateRoomScene(this.refs, this.session.state, this.session.prevHero, alpha, seconds)
    updateRoomFog(this.refs, this.session.state.tick, seconds, motionReduced(this.options.settings))
    this.attackMarker.update(this.options.room, this.session.state)
    this.hud.update(this.session.state)
    this.skills.update(this.session.state)
    this.fps.frame(now, this.clock.slowFrames)
    followHero(this.camera, this.cameraOffset, this.refs.hero.position.x, this.refs.hero.position.z)
    this.effects.update(delta, this.camera)
    this.effects.shaken(this.camera, () => {
      this.renderer.render(this.refs.scene, this.camera)
      this.silhouettes.render(this.renderer, this.refs.scene, this.camera)
    })
    this.countLoot(delta)

    if (this.session.finished && !this.verdictShown) {
      this.verdictShown = true
      this.onFinished(this.session)
    }
    this.frameId = requestAnimationFrame(this.frame)
  }
}
