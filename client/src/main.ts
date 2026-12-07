import './style.css'
import { WebGLRenderer } from 'three'
import { TICK_RATE, demoRoom } from '@castle-raid/sim'
import { ApiError, verifyRaid } from './api.ts'
import { FixedStepClock } from './game/loop.ts'
import { RaidSession } from './game/session.ts'
import { combineInputs, TouchControls } from './input/joystick.ts'
import { KeyboardInput } from './input/keyboard.ts'
import { lockMobileGestures } from './input/mobile.ts'
import { createCamera, fitCamera } from './scene/camera.ts'
import { buildRoomScene, updateRoomScene } from './scene/room-scene.ts'
import { SettingsStore } from './settings.ts'
import { FpsCounter } from './ui/fps.ts'
import { Hud } from './ui/hud.ts'

const app = document.getElementById('app')
if (!app) throw new Error('#app introuvable')

const params = new URLSearchParams(location.search)
if (params.has('touch')) document.body.classList.add('force-touch')

// ?seed=123 rejoue toujours la même graine (utile pour comparer ou déboguer).
function pickSeed(): number {
  const fixed = params.get('seed')
  if (fixed !== null && /^\d+$/.test(fixed)) return Number(fixed) >>> 0
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1
}

let renderer: WebGLRenderer
try {
  renderer = new WebGLRenderer({ antialias: true })
} catch {
  app.textContent = 'WebGL est indisponible sur cet appareil.'
  throw new Error('WebGL indisponible')
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
app.append(renderer.domElement)

const room = demoRoom()
const refs = buildRoomScene(room)
const camera = createCamera(room, window.innerWidth / window.innerHeight)
const hud = new Hud(app)
const settings = new SettingsStore()
const fps = new FpsCounter(app)
fps.setVisible(settings.get().showFps)
settings.subscribe((s) => fps.setVisible(s.showFps))
lockMobileGestures()
const keyboard = new KeyboardInput()
const touch = new TouchControls(app)
const clock = new FixedStepClock(1000 / TICK_RATE)

let session = new RaidSession(room, pickSeed())
let started = false
let verdictShown = false

function resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight)
  fitCamera(camera, room, window.innerWidth / window.innerHeight)
}
window.addEventListener('resize', resize)
resize()

function startNewRaid(): void {
  session = new RaidSession(room, pickSeed())
  started = false
  verdictShown = false
  clock.reset()
  hud.hideVerdict()
  hud.setHint('Déplace-toi pour commencer')
}
hud.onReplay(startNewRaid)
startNewRaid()

function onFinished(finished: RaidSession): void {
  const claimed = finished.claimedResult()
  if (!claimed || finished.state.status === 'running') return
  hud.showVerdict(finished.state.status, finished.state)
  hud.setVerification({ kind: 'pending' })
  verifyRaid(finished.replay(), claimed)
    .then((answer) => {
      if (session === finished) hud.setVerification({ kind: answer.match ? 'match' : 'mismatch' })
    })
    .catch((error: unknown) => {
      if (session === finished) hud.setVerification({ kind: 'error', message: error instanceof ApiError ? error.message : 'erreur inconnue' })
    })
}

let last = performance.now()
function frame(now: number): void {
  const delta = now - last
  last = now
  const input = combineInputs(keyboard.read(), touch.read())

  // Le raid ne démarre qu'au premier geste : la simulation compte en ticks, pas en temps réel.
  if (!started && (input.mx !== 0 || input.my !== 0 || input.attack)) {
    started = true
    clock.reset()
    hud.setHint(null)
  }

  let alpha = 1
  if (started && !session.finished) {
    const advance = clock.advance(delta)
    for (let i = 0; i < advance.steps; i++) session.tick(input)
    alpha = session.finished ? 1 : advance.alpha
  }

  updateRoomScene(refs, session.state, session.prevHero, alpha)
  hud.update(session.state)
  fps.frame(now, clock.slowFrames)
  renderer.render(refs.scene, camera)

  if (session.finished && !verdictShown) {
    verdictShown = true
    onFinished(session)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
