<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CASTLE_VERSION, DEFAULT_BUILD, DEFAULT_HERO, MODULAR_CASTLE_VERSION, PLAYABLE_LIMITS, emptyModularCastle, limitsForLevel, validateCastle } from '@pylfaur/sim'
import type { CastlePlan, HeroBuild, HeroId, RaidResult, Replay, Room } from '@pylfaur/sim'
import { ApiError } from './api.ts'
import type { VerifyResponse } from './api.ts'
import { getSoundPlayer } from './audio/sound-player.ts'
import { checkSession, logout } from './auth-api.ts'
import { fetchMyCastle, listOtherCastles, publishCastle } from './castles-api.ts'
import type { CastleSummary } from './castles-api.ts'
import { fetchReceivedRaids, fetchSentRaids } from './journal-api.ts'
import type { ReceivedRaid, SentRaid } from './journal-api.ts'
import { deleteFeedback, fetchFeedback, sendFeedback, validateFeedback } from './feedback-api.ts'
import type { FeedbackCategory, FeedbackItem, FeedbackStatus } from './feedback-api.ts'
import type { FeedbackContext } from './feedback-context.ts'
import { achievementAction, buyHeroTalent, descendMine, equipHeroSkills, fetchProfile, hireWorker, markTutorialSeen, refundHeroTalent, resetHeroTalents, setHero, upgradeCastle, upgradeWarehouse } from './profile-api.ts'
import type { Profile } from './profile-api.ts'
import { canStartRaid, finishRaid, startRaid } from './raids-api.ts'
import { fetchReplay } from './replay-api.ts'
import type { RaidReplay } from './replay-api.ts'
import { CastleEditor } from './editor/castle-editor.ts'
import { clearSession, loadSession, saveSession } from './session.ts'
import type { Session } from './session.ts'
import type { RaidAction } from './game/raid-game.ts'
import { backdropFor } from './backdrop-mode.ts'
import { useBoot } from './boot.ts'
import { applyMotionSetting, useSettings } from './use-settings.ts'
import { modelsReady } from './scene/game-models.ts'
import { loadHero } from './scene/hero-models.ts'
import BackdropLayer from './components/BackdropLayer.vue'
import FeedbackModal from './components/FeedbackModal.vue'
import TutorialModal from './components/TutorialModal.vue'
import SplashScreen from './components/SplashScreen.vue'
import AdminScreen from './screens/AdminScreen.vue'
import AuthScreen from './screens/AuthScreen.vue'
import HeroScreen from './screens/HeroScreen.vue'
import JournalScreen from './screens/JournalScreen.vue'
import SettingsScreen from './screens/SettingsScreen.vue'
import TalentScreen from './screens/TalentScreen.vue'
import WorkshopScreen from './screens/WorkshopScreen.vue'
import EditorScreen from './screens/EditorScreen.vue'
import MenuScreen from './screens/MenuScreen.vue'
import RaidHeroScreen from './screens/RaidHeroScreen.vue'
import RaidListScreen from './screens/RaidListScreen.vue'
import RaidScreen from './screens/RaidScreen.vue'
import ReplayScreen from './screens/ReplayScreen.vue'

import AchievementScreen from './screens/AchievementScreen.vue'
import { shouldHandleEscape } from './input/escape.ts'
import { abandonNote } from './ui/abandon-note.ts'
import { BACK_TARGET } from './navigation.ts'
import type { Screen } from './navigation.ts'
import AchievementNotice from './components/AchievementNotice.vue'

const screen = ref<Screen>('menu')
// Échap revient à l'écran précédent ; le raid et l'éditeur gèrent la touche eux-mêmes.
function onEscape(event: KeyboardEvent): void {
  if (!session.value || !shouldHandleEscape(event)) return
  if (screen.value === 'replay') return exitReplay()
  if (screen.value === 'raid-hero') return closeRaidChoice()
  const back = BACK_TARGET[screen.value]
  if (back) screen.value = back
}
window.addEventListener('keydown', onEscape)
onBeforeUnmount(() => window.removeEventListener('keydown', onEscape))
// Compte obligatoire : sans session valable, seul l'écran de connexion s'affiche.
const session = ref<Session | null>(loadSession())
const authNotice = ref<string | undefined>(undefined)
const { settings, update: updateSettings } = useSettings()
applyMotionSetting(settings)
// Le splash reste affiché tant que le serveur, le profil et le décor ne sont pas prêts.
const { complete: completeBoot, progress: bootProgress, label: bootLabel, finished: bootFinished } = useBoot()
const backdrop = computed(() => backdropFor(screen.value, session.value !== null))
// La musique accompagne les menus et l'éditeur, et se tait dès qu'on joue ou qu'on regarde un raid.
watch(
  () => screen.value === 'raid-other' || screen.value === 'test' || screen.value === 'replay',
  (inRaid) => getSoundPlayer().setMusic(!inRaid),
  { immediate: true },
)
// Or, trophées et état de mon château, affichés dans le menu.
const profile = ref<Profile | null>(null)
const achievementBusy = ref(false)
const achievementError = ref<string>()
async function updateAchievement(action: 'claim' | 'watched', id: string) {
  const current = session.value
  if (!current || achievementBusy.value) return
  achievementBusy.value = true
  achievementError.value = undefined
  try {
    const next = await withToken(token => achievementAction(token, action, id))
    if (session.value === current) profile.value = next
  } catch (error) {
    achievementError.value = errorText(error)
  } finally { achievementBusy.value = false }
}
const testRoom = ref<Room | null>(null)
// Plan testé : c'est lui, et non l'état de l'éditeur à la fin du test, que la publication enverra avec sa preuve.
let testPlan: CastlePlan | null = null
const notice = ref<string | undefined>(undefined)
const loading = ref(false)
const list = ref<CastleSummary[] | null>(null)
const listError = ref<string | undefined>(undefined)
const raidBusy = ref(false)
const raidChoice = ref<{ id: string; owner?: string; origin: 'list' | 'raid-other' | 'replay' } | null>(null)
const raidError = ref<string>()
// Raid en cours sur le château d'un autre : la graine vient du serveur.
const received = ref<ReceivedRaid[] | null>(null)
const sent = ref<SentRaid[] | null>(null)
const journalError = ref<string | undefined>(undefined)
const journalTab = ref<'received' | 'sent'>('received')
const replayBusy = ref(false)
// Raid terminé qu'on regarde depuis le journal.
const watching = ref<{ raid: RaidReplay; room: Room } | null>(null)
// D'où on est venu voir un raid : du journal, ou de l'écran de fin d'un raid (on revient alors à la liste).
const replayOrigin = ref<'journal' | 'raid'>('journal')
const target = ref<{ raidId: string; castleId: string; owner?: string; seed: number; hero: HeroId; build: HeroBuild; room: Room; canRetry: boolean } | null>(null)

// Le château en cours d'édition vit ici, au-dessus des écrans : on le retrouve en revenant d'un test.
const editor = new CastleEditor()
let editorLoaded = false

// ?seed=123 rejoue toujours la même graine (utile pour comparer ou déboguer).
const fixedSeed = new URLSearchParams(location.search).get('seed')
function pickSeed(): number {
  if (fixedSeed !== null && /^\d+$/.test(fixedSeed)) return Number(fixedSeed) >>> 0
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1
}

// Le héros choisi se charge dès qu'on le connaît, et le nouveau dès qu'on en change.
watch(
  () => profile.value?.hero,
  (hero) => {
    if (hero) void loadHero(hero)
  },
)

// Au démarrage, on vérifie que le jeton est encore accepté. Serveur injoignable : on garde la session, les appels diront l'erreur.
onMounted(async () => {
  try {
    const current = session.value
    if (!current) return
    try {
      if (!(await checkSession(current.token))) {
        expireSession('Ta session a expiré, reconnecte-toi.')
        return
      }
    } catch {
      // hors ligne : on n'efface pas une session peut-être valable
    }
    completeBoot('session')
    await refreshProfile()
  } finally {
    // Sans session (ou session expirée), il n'y a ni serveur à attendre ni profil à charger.
    completeBoot('session')
    completeBoot('profile')
    // Le décor comprend le château et, si on le connaît, le héros choisi (un échec n'empêche pas de jouer).
    const hero = profile.value?.hero
    void Promise.all([modelsReady(), hero ? loadHero(hero) : null]).then(() => completeBoot('models'))
  }
})

// Le menu montre un profil à jour : relu à chaque retour au menu. Une erreur ne bloque rien (le profil reste celui d'avant).
async function refreshProfile(): Promise<void> {
  const current = session.value
  if (!current) return
  try {
    const next = await withToken((token) => fetchProfile(token))
    if (session.value === current) profile.value = next
  } catch {
    // serveur injoignable ou session expirée (déjà gérée par withToken)
  }
}

// Sur l'Atelier, le profil se relit chaque minute : la carte repart de l'état exact du serveur.
const WORKSHOP_REFRESH_MS = 60_000
let workshopTimer: ReturnType<typeof setInterval> | undefined

watch(screen, (next) => {
  if (next === 'menu') void refreshProfile()
  clearInterval(workshopTimer)
  workshopTimer = next === 'workshop' ? setInterval(() => void refreshProfile(), WORKSHOP_REFRESH_MS) : undefined
})

// Tutoriel d'accueil : il s'ouvre seul la première fois, au menu, une fois le chargement fini ; le « ? » du menu le rouvre.
const tutorialOpen = ref(false)
// Fermé pendant cette visite : un profil relu avant que le serveur l'ait noté ne le rouvre pas.
let tutorialClosed = false
watch(
  () => bootFinished.value && screen.value === 'menu' && profile.value?.tutorialSeen === false,
  (first) => {
    if (first && !tutorialClosed) tutorialOpen.value = true
  },
)

async function closeTutorial(): Promise<void> {
  tutorialOpen.value = false
  tutorialClosed = true
  if (!profile.value || profile.value.tutorialSeen) return
  profile.value = { ...profile.value, tutorialSeen: true }
  try {
    await withToken((token) => markTutorialSeen(token))
  } catch {
    // serveur injoignable : il se rouvrira à la prochaine visite
  }
}

function startSession(next: Session): void {
  saveSession(next)
  session.value = next
  authNotice.value = undefined
  screen.value = 'menu'
  void refreshProfile()
}

// Remet l'état du joueur à zéro : un autre compte ne doit pas retrouver le château de l'éditeur du précédent.
function resetPlayerState(): void {
  clearSession()
  session.value = null
  profile.value = null
  tutorialOpen.value = false
  tutorialClosed = false
  feedbackOpen.value = false
  adminItems.value = null
  editor.load(emptyModularCastle())
  editorLoaded = false
  notice.value = undefined
  list.value = null
  received.value = null
  sent.value = null
  journalTab.value = 'received'
  watching.value = null
  target.value = null
  raidChoice.value = null
  raidError.value = undefined
  testRoom.value = null
  testPlan = null
  screen.value = 'menu'
}

function expireSession(message: string): void {
  resetPlayerState()
  authNotice.value = message
}

async function signOut(): Promise<void> {
  const current = session.value
  resetPlayerState()
  authNotice.value = undefined
  if (current) await logout(current.token)
}

// Appel authentifié : un jeton refusé par le serveur ramène à l'écran de connexion.
async function withToken<T>(call: (token: string) => Promise<T>): Promise<T> {
  const current = session.value
  if (!current) throw new ApiError('Connexion requise.', 401)
  try {
    return await call(current.token)
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) expireSession('Ta session a expiré, reconnecte-toi.')
    throw error
  }
}

// Première ouverture de l'éditeur : on reprend mon château publié s'il existe, sinon on part d'un château vide.
async function openEditor(): Promise<void> {
  if (!editorLoaded) {
    loading.value = true
    try {
      const mine = await withToken((token) => fetchMyCastle(token))
      if (mine && (mine.plan.version === CASTLE_VERSION || mine.plan.version === MODULAR_CASTLE_VERSION)) {
        editor.load(mine.plan)
        notice.value = 'Ton château publié est chargé.'
      } else if (mine) {
        // Ancien format (avant les salles modulables) : toujours en ligne et jouable, mais il ne s'édite plus ; le prochain château publié le remplacera.
        notice.value = 'Ton château publié est dans un ancien format : il reste en ligne, mais tu repars d’un château neuf aux salles modulables.'
      }
    } catch (error) {
      notice.value = error instanceof RangeError ? 'Ton château publié n’a pas pu être lu : château vide.' : 'Serveur injoignable : tu pars d’un château vide.'
    }
    editorLoaded = true
    loading.value = false
  }
  // L'éditeur suit le niveau du château : salles, budget et contenus débloqués.
  if (profile.value) editor.setLimits(limitsForLevel(profile.value.level))
  screen.value = 'editor'
}

function startTest(): void {
  const validation = editor.validation
  if (!validation.ok) return
  testRoom.value = validation.room
  testPlan = editor.plan
  screen.value = 'test'
}

// Après une victoire en test : le serveur rejoue la preuve sur ce plan avant d'accepter la publication.
const publishAction: RaidAction = {
  label: 'Publier mon château',
  run: async (raid) => {
    const plan = testPlan
    if (!plan) return { ok: false, message: 'Aucun château à publier.' }
    const published = await withToken((token) => publishCastle(token, plan, raid.replay())).catch((error: unknown) => {
      getSoundPlayer().play('error')
      throw error
    })
    getSoundPlayer().play('publish')
    return {
      ok: true,
      message: published.created
        ? `Château publié ✔ (n° ${published.id}). Les autres joueurs peuvent maintenant le piller.`
        : `Château mis à jour ✔ (n° ${published.id}).`,
    }
  },
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Erreur inconnue')

async function openList(): Promise<void> {
  screen.value = 'list'
  list.value = null
  listError.value = undefined
  try {
    list.value = await withToken((token) => listOtherCastles(token))
  } catch (error) {
    listError.value = errorText(error)
    list.value = []
  }
}

// Héros choisi (celui du profil) : pour le test de son château. Les raids sur un château prennent celui du serveur.
const chosenHero = computed<HeroId>(() => profile.value?.hero ?? DEFAULT_HERO)
// Le test du château se joue avec le héros et le build du joueur : c'est la preuve qu'il envoie pour publier.
const chosenBuild = computed<HeroBuild>(() => profile.value?.heroes[chosenHero.value]?.build ?? DEFAULT_BUILD)
const viewedHero = ref<HeroId>(DEFAULT_HERO)
const heroBusy = ref(false)
const heroError = ref<string | undefined>(undefined)

async function openHero(): Promise<void> {
  if (!profile.value) return
  heroError.value = undefined
  viewedHero.value = chosenHero.value
  screen.value = 'hero'
  await refreshProfile()
}

// Arbre de talents d'un héros : acheter un nœud, équiper une compétence, tout remettre à zéro. Le serveur décide, un refus s'affiche tel quel.
const talentHero = ref<HeroId>(DEFAULT_HERO)
const talentBusy = ref(false)
const talentError = ref<string | undefined>(undefined)

function openTalents(hero: HeroId): void {
  talentHero.value = hero
  talentError.value = undefined
  screen.value = 'talents'
}

// Une action réussie ne s'annonce pas : l'écran se met à jour et le son le dit ; seul un refus s'affiche.
async function talentAction(action: (token: string, hero: HeroId) => Promise<Profile>, sound: 'upgrade' | 'select' | 'erase'): Promise<void> {
  if (talentBusy.value) return
  talentBusy.value = true
  talentError.value = undefined
  try {
    profile.value = await withToken((token) => action(token, talentHero.value))
    getSoundPlayer().play(sound)
  } catch (error) {
    getSoundPlayer().play('error')
    talentError.value = errorText(error)
    await refreshProfile()
  } finally {
    talentBusy.value = false
  }
}

const buyTalent = (id: string) => talentAction((token, hero) => buyHeroTalent(token, hero, id), 'upgrade')
const refundTalent = (id: string) => talentAction((token, hero) => refundHeroTalent(token, hero, id), 'erase')
const equipSkills = (slots: [number, number, number]) => talentAction((token, hero) => equipHeroSkills(token, hero, slots), 'select')
const resetTalents = () => talentAction((token, hero) => resetHeroTalents(token, hero), 'erase')

// Équipe une compétence depuis « Mes héros » : pour n'importe quel héros, sans passer par l'arbre.
async function equipFor(hero: HeroId, slots: [number, number, number]): Promise<void> {
  if (heroBusy.value) return
  heroBusy.value = true
  heroError.value = undefined
  try {
    profile.value = await withToken((token) => equipHeroSkills(token, hero, slots))
    getSoundPlayer().play('select')
  } catch (error) {
    getSoundPlayer().play('error')
    heroError.value = errorText(error)
  } finally {
    heroBusy.value = false
  }
}

async function setDefaultHero(hero: HeroId): Promise<void> {
  const current = profile.value
  if (!current || hero === current.hero || heroBusy.value) return
  const currentSession = session.value
  heroBusy.value = true
  heroError.value = undefined
  try {
    const saved = await withToken((token) => setHero(token, hero))
    if (profile.value && session.value === currentSession) profile.value = { ...profile.value, hero: saved }
  } catch (error) {
    heroError.value = errorText(error)
  } finally {
    heroBusy.value = false
  }
}

// Atelier : monter le château d'un niveau, embaucher, descendre dans la mine, agrandir l'entrepôt. Le serveur débite l'or (et le bois et la pierre
// de l'amélioration) ; un refus s'affiche tel quel.
const workshopBusy = ref(false)
const workshopError = ref<string | undefined>(undefined)

async function openWorkshop(): Promise<void> {
  if (!profile.value) return
  workshopError.value = undefined
  screen.value = 'workshop'
  await refreshProfile()
}

async function workshopAction(action: (token: string) => Promise<Profile>, sound: 'upgrade' | 'hire' | 'descend' | 'warehouse'): Promise<void> {
  if (workshopBusy.value) return
  workshopBusy.value = true
  workshopError.value = undefined
  try {
    profile.value = await withToken(action)
    getSoundPlayer().play(sound)
  } catch (error) {
    getSoundPlayer().play('error')
    workshopError.value = errorText(error)
    await refreshProfile()
  } finally {
    workshopBusy.value = false
  }
}

const upgrade = () => workshopAction((token) => upgradeCastle(token), 'upgrade')
const hire = (kind: 'miner' | 'lumberjack') => workshopAction((token) => hireWorker(token, kind), 'hire')
const descend = () => workshopAction((token) => descendMine(token), 'descend')
const growWarehouse = () => workshopAction((token) => upgradeWarehouse(token), 'warehouse')

// Retours des joueurs : le formulaire (tous les comptes) et la page de l'administrateur.
const feedbackOpen = ref(false)
const feedbackBusy = ref(false)
const feedbackError = ref<string | undefined>(undefined)
const feedbackDone = ref(false)

function openFeedback(): void {
  feedbackError.value = undefined
  feedbackDone.value = false
  feedbackOpen.value = true
}

async function submitFeedback(feedback: { category: FeedbackCategory; message: string; context: FeedbackContext }): Promise<void> {
  if (feedbackBusy.value) return
  feedbackBusy.value = true
  feedbackError.value = undefined
  try {
    await withToken((token) => sendFeedback(token, feedback))
    feedbackDone.value = true
    getSoundPlayer().play('publish')
  } catch (error) {
    getSoundPlayer().play('error')
    feedbackError.value = errorText(error)
  } finally {
    feedbackBusy.value = false
  }
}

const adminItems = ref<FeedbackItem[] | null>(null)
const adminTotal = ref(0)
const adminPending = ref(0)
const adminError = ref<string | undefined>(undefined)
const adminBusy = ref(false)
let adminFilter: { status?: FeedbackStatus; category?: FeedbackCategory } = { status: 'new' }

// Le serveur est seul juge des droits : s'il refuse (403), l'écran se ferme et le menu relit le profil.
async function adminCall<T>(call: (token: string) => Promise<T>): Promise<T | undefined> {
  try {
    return await withToken(call)
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      screen.value = 'menu'
      return undefined
    }
    adminError.value = errorText(error)
    return undefined
  }
}

async function loadAdmin(): Promise<void> {
  adminError.value = undefined
  const page = await adminCall((token) => fetchFeedback(token, adminFilter))
  if (!page) {
    adminItems.value ??= []
    return
  }
  adminItems.value = page.items
  adminTotal.value = page.total
  adminPending.value = page.pending
  if (profile.value?.isAdmin) profile.value = { ...profile.value, pendingFeedback: page.pending }
}

async function openAdmin(): Promise<void> {
  screen.value = 'admin'
  adminItems.value = null
  adminFilter = { status: 'new' }
  await loadAdmin()
}

function filterAdmin(filter: { status?: FeedbackStatus; category?: FeedbackCategory }): void {
  adminFilter = filter
  adminItems.value = null
  void loadAdmin()
}

async function validateOne(id: string): Promise<void> {
  adminBusy.value = true
  try {
    await adminCall((token) => validateFeedback(token, id))
    await loadAdmin()
  } finally {
    adminBusy.value = false
  }
}

async function deleteOne(id: string): Promise<void> {
  await adminCall((token) => deleteFeedback(token, id))
  // L'écran a pu être quitté pendant le délai d'annulation : rien à relire alors.
  if (screen.value === 'admin') await loadAdmin()
}

async function openJournal(): Promise<void> {
  screen.value = 'journal'
  received.value = null
  sent.value = null
  journalError.value = undefined
  try {
    const [r, s] = await Promise.all([withToken((token) => fetchReceivedRaids(token)), withToken((token) => fetchSentRaids(token))])
    received.value = r
    sent.value = s
    // Le serveur les a notés comme vus : la pastille du menu n'a plus lieu d'être.
    if (profile.value) profile.value = { ...profile.value, newRaids: 0 }
  } catch (error) {
    journalError.value = errorText(error)
    received.value = []
    sent.value = []
  }
}

// Depuis le menu, le journal s'ouvre sur les raids subis ; en revenant d'un replay, il est retrouvé tel quel.
function enterJournal(): void {
  journalTab.value = 'received'
  void openJournal()
}

async function openReplay(id: string): Promise<void> {
  if (replayBusy.value) return
  replayBusy.value = true
  journalError.value = undefined
  try {
    const raid = await withToken((token) => fetchReplay(token, id))
    const validation = validateCastle(raid.plan, PLAYABLE_LIMITS)
    if (!validation.ok) {
      journalError.value = 'Ce château est illisible.'
      return
    }
    // Le joueur a pu quitter le journal pendant le chargement.
    if (screen.value !== 'journal') return
    watching.value = { raid, room: validation.room }
    replayOrigin.value = 'journal'
    screen.value = 'replay'
  } catch (error) {
    journalError.value = errorText(error)
  } finally {
    replayBusy.value = false
  }
}

// Depuis l'écran de fin d'un raid : revoir ce raid, puis revenir à la liste des châteaux.
async function watchLastRaid(): Promise<void> {
  const current = target.value
  if (!current || replayBusy.value) return
  replayBusy.value = true
  try {
    const raid = await withToken((token) => fetchReplay(token, current.raidId))
    const validation = validateCastle(raid.plan, PLAYABLE_LIMITS)
    if (!validation.ok) throw new Error('Ce château est illisible.')
    const canRetry = current.canRetry && await withToken(token => canStartRaid(token, current.castleId)).catch(() => false)
    if (screen.value !== 'raid-other' || target.value !== current) return
    current.canRetry = canRetry
    watching.value = { raid, room: validation.room }
    replayOrigin.value = 'raid'
    screen.value = 'replay'
  } catch (error) {
    listError.value = errorText(error)
    screen.value = 'list'
  } finally {
    replayBusy.value = false
  }
}

function exitReplay(): void {
  if (replayOrigin.value === 'raid') void openList()
  else screen.value = 'journal'
}

function openRaidChoice(id: string): void {
  if (!profile.value) return
  showRaidChoice(id, list.value?.find(castle => castle.id === id)?.owner.username, 'list')
}

function showRaidChoice(id: string, owner: string | undefined, origin: NonNullable<typeof raidChoice.value>['origin']): void {
  raidError.value = undefined
  raidChoice.value = { id, owner, origin }
  screen.value = 'raid-hero'
}

function closeRaidChoice(): void {
  if (raidBusy.value || !raidChoice.value) return
  // Le raid terminé a été démonté. En quittant son choix, on revient à la liste actualisée.
  if (raidChoice.value.origin === 'raid-other') void openList()
  else screen.value = raidChoice.value.origin
  raidChoice.value = null
}

async function retryCastle(): Promise<void> {
  const current = target.value
  const origin = screen.value
  if (!current?.canRetry || !profile.value || raidBusy.value || (origin !== 'replay' && origin !== 'raid-other')) return
  raidBusy.value = true
  try {
    const available = await withToken(token => canStartRaid(token, current.castleId))
    if (screen.value !== origin || target.value !== current) return
    current.canRetry = available
    if (available) showRaidChoice(current.castleId, current.owner, origin)
    else void openList()
  } catch {
    if (screen.value === origin && target.value === current) void openList()
  } finally {
    raidBusy.value = false
  }
}

async function settleCurrentRaid(replay: Replay, claimed: RaidResult): Promise<VerifyResponse> {
  const current = target.value!
  const answer = await withToken(token => finishRaid(token, current.raidId, replay, claimed))
  current.canRetry = answer.canRetry === true
  void refreshProfile()
  return answer
}

async function raidCastle(hero: HeroId): Promise<void> {
  const choice = raidChoice.value
  const currentSession = session.value
  if (!choice || raidBusy.value) return
  raidBusy.value = true
  raidError.value = undefined
  try {
    const raid = await withToken((token) => startRaid(token, choice.id, undefined, hero))
    if (session.value !== currentSession || screen.value !== 'raid-hero') return
    const validation = validateCastle(raid.plan, PLAYABLE_LIMITS)
    if (!validation.ok) throw new Error('Ce château est illisible.')
    target.value = { raidId: raid.raidId, castleId: raid.castleId, owner: choice.owner, seed: raid.seed, hero: raid.hero, build: raid.build, room: validation.room, canRetry: false }
    raidChoice.value = null
    screen.value = 'raid-other'
  } catch (error) {
    if (session.value !== currentSession) return
    if (choice.origin !== 'list' && error instanceof ApiError && (error.status === 409 || error.status === 429)) {
      if (target.value) target.value.canRetry = false
      raidChoice.value = null
      await openList()
    } else if (error instanceof ApiError && error.status === 404) {
      raidChoice.value = null
      await openList()
      listError.value = errorText(error)
    } else {
      raidError.value = errorText(error)
    }
  } finally {
    raidBusy.value = false
  }
}
</script>

<template>
  <BackdropLayer
    v-if="backdrop"
    :class="{ 'backdrop-session': session }"
    :blurred="backdrop.blurred"
    :enabled="settings.backdrop3d"
    :reduced-motion="settings.reduceMotion"
    @ready="completeBoot('scene')"
  />
  <Transition name="screen" mode="out-in">
  <AuthScreen v-if="!session" :notice="authNotice" @authenticated="startSession" />
  <MenuScreen
    v-else-if="screen === 'menu'"
    :can-edit="!loading"
    :can-raid-others="true"
    :username="session.username"
    :profile="profile"
    @achievements="achievementError = undefined; screen = 'achievements'; refreshProfile()"
    @edit="openEditor"
    @raid-others="openList"
    @workshop="openWorkshop"
    @journal="enterJournal"
    @hero="openHero"
    @settings="screen = 'settings'"
    @help="tutorialOpen = true"
    @feedback="openFeedback"
    @admin="openAdmin"
    @logout="signOut"
  />
  <EditorScreen v-else-if="screen === 'editor'" :editor="editor" :notice="notice" :hero="chosenHero" @test="startTest" @back="screen = 'menu'" />
  <HeroScreen v-else-if="screen === 'hero' && profile" v-model:viewed="viewedHero" :hero="profile.hero" :progress="profile.heroes" :busy="heroBusy" :error="heroError" @default="setDefaultHero" @talents="openTalents" @equip="equipFor" @back="screen = 'menu'" />
  <TalentScreen
    v-else-if="screen === 'talents' && profile"
    :hero="talentHero"
    :state="profile.heroes[talentHero]"
    :gold="profile.gold"
    :busy="talentBusy"
    :error="talentError"
    @buy="buyTalent"
    @refund="refundTalent"
    @equip="equipSkills"
    @reset="resetTalents"
    @back="screen = 'hero'"
  />
  <WorkshopScreen
    v-else-if="screen === 'workshop' && profile"
    :profile="profile"
    :busy="workshopBusy"
    :error="workshopError"
    @upgrade="upgrade"
    @hire="hire"
    @descend="descend"
    @warehouse="growWarehouse"
    @back="screen = 'menu'"
  />
  <AdminScreen
    v-else-if="screen === 'admin'"
    :items="adminItems"
    :total="adminTotal"
    :pending="adminPending"
    :error="adminError"
    :busy="adminBusy"
    @back="screen = 'menu'"
    @refresh="filterAdmin(adminFilter)"
    @filter="filterAdmin"
    @validate="validateOne"
    @delete="deleteOne"
  />
  <AchievementScreen v-else-if="screen === 'achievements'" :book="profile?.achievements" :error="achievementError" :busy="achievementBusy" @claim="updateAchievement('claim', $event)" @retry="refreshProfile" @back="screen = 'menu'" />
  <SettingsScreen v-else-if="screen === 'settings'" :settings="settings" @change="updateSettings" @back="screen = 'menu'" />
  <JournalScreen
    v-else-if="screen === 'journal'"
    :received="received"
    :sent="sent"
    :error="journalError"
    :initial-tab="journalTab"
    :busy="replayBusy"
    @refresh="openJournal"
    @replay="openReplay"
    @tab="journalTab = $event"
    @back="screen = 'menu'"
  />
  <ReplayScreen
    v-else-if="screen === 'replay' && watching"
    :key="`replay-${watching.raid.raidId}`"
    :room="watching.room"
    :raid="watching.raid"
    @watched="updateAchievement('watched', watching.raid.raidId)"
    :exit-label="replayOrigin === 'raid' ? 'Retour à la liste' : 'Retour au journal'"
    :can-retry="replayOrigin === 'raid' && target?.canRetry"
    @retry="retryCastle"
    @exit="exitReplay"
  />
  <RaidListScreen
    v-else-if="screen === 'list'"
    :castles="list"
    :error="listError"
    @select="openRaidChoice"
    @refresh="openList"
    @back="screen = 'menu'"
  />
  <RaidHeroScreen
    v-else-if="screen === 'raid-hero' && raidChoice && profile"
    :default-hero="chosenHero"
    :progress="profile.heroes"
    :owner="raidChoice.owner"
    :busy="raidBusy"
    :error="raidError"
    @launch="raidCastle"
    @back="closeRaidChoice"
  />
  <RaidScreen
    v-else-if="screen === 'raid-other' && target"
    :key="`raid-${target.raidId}`"
    :room="target.room"
    :hero="target.hero"
    :build="target.build"
    :seed="() => target!.seed"
    :replayable="false"
    exit-label="Retour à la liste"
    :abandon-note="abandonNote(profile?.trophies ?? 0)"
    follow-ups
    :verify="settleCurrentRaid"
    @exit="openList"
    @watch="watchLastRaid"
    @retry="retryCastle"
  />
  <RaidScreen
    v-else-if="testRoom"
    key="test"
    :room="testRoom"
    :hero="chosenHero"
    :build="chosenBuild"
    :seed="pickSeed"
    exit-label="Retour à l'éditeur"
    :action="publishAction"
    @exit="screen = 'editor'"
  />
  </Transition>
  <AchievementNotice v-if="session" :key="session.username" :username="session.username" :book="profile?.achievements" :enabled="settings.achievementNotices" :ready="bootFinished" />
  <TutorialModal v-if="tutorialOpen && session" @close="closeTutorial" />
  <FeedbackModal
    v-if="feedbackOpen && session"
    :level="profile?.level"
    :hero="profile?.hero"
    :busy="feedbackBusy"
    :error="feedbackError"
    :done="feedbackDone"
    @close="feedbackOpen = false"
    @submit="submitFeedback"
  />
  <Transition name="splash">
    <SplashScreen v-if="!bootFinished" :progress="bootProgress" :label="bootLabel" />
  </Transition>
</template>
