import { HERO_IDS, checkBuildShape, isHeroId, isValidLevel } from '@pylfaur/sim'
import type { HeroBuild, HeroId, HeroProgress } from '@pylfaur/sim'
import { ApiError, callApi } from './api.ts'
import { bearer } from './auth-api.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

// L'Atelier tel que le serveur le calcule à l'instant de la réponse : travailleurs, entrepôt et grille de la mine en cours.
export interface WorkshopInfo {
  // Heure du serveur à cette réponse, et instant jusqu'auquel le bois est compté : de quoi animer sans se tromper (voir `workshop-live.ts`).
  nowMs: number
  woodAtMs: number
  miners: number
  maxMiners: number
  // Prix du prochain mineur ou bûcheron ; null quand le niveau du château n'en permet plus.
  minerPrice: number | null
  lumberjacks: number
  maxLumberjacks: number
  lumberjackPrice: number | null
  warehouse: { level: number; cap: number; nextCap: number | null; price: number | null }
  // `status` : les mineurs creusent, la grille est finie (ils attendent qu'on paie la descente) ou l'entrepôt est plein.
  // `atMs` : instant jusqu'auquel la mine est comptée.
  mine: {
    depth: number
    cells: number
    dug: number
    stonePerCell: number
    status: 'digging' | 'finished' | 'full'
    descentCost: number | null
    atMs: number
  }
  woodPerHour: number
  stonePerHour: number
}

// Un héros : niveau et barre d'expérience, compétences et talents choisis, points de l'arbre, prix de sa remise à zéro.
export interface HeroState extends HeroProgress {
  build: HeroBuild
  // Points gagnés (2 par niveau) et dépensés dans l'arbre.
  points: { total: number; spent: number }
  // Or à payer pour tout remettre à zéro ; 0 quand il n'y a rien à rendre.
  respecCost: number
}

export interface Profile {
  achievements?: import('@pylfaur/sim').AchievementBook
  username: string
  // Héros par défaut, présélectionné avant un raid.
  hero: HeroId
  // Raids subis pas encore vus dans le journal.
  newRaids: number
  // Faux tant que le tutoriel d'accueil n'a pas été fermé une fois.
  tutorialSeen: boolean
  gold: number
  // Bois et pierre en stock (production de l'Atelier comprise).
  wood: number
  stone: number
  workshop: WorkshopInfo
  // Niveau, barre d'expérience et plafond (selon le château) de chacun des trois héros.
  heroes: Record<HeroId, HeroState>
  trophies: number
  // Compte administrateur (page des retours des joueurs) et nombre de retours à traiter ; absents pour un joueur simple.
  isAdmin?: boolean
  pendingFeedback?: number
  // Niveau du château (1 à 10) : ce qu'il permet se lit dans le sim (`limitsForLevel`, `nextUpgrade`).
  level: number
  // Mon château publié : trésor, plafond du trésor et fin du bouclier (une date passée = plus protégé).
  castle: { id: string; treasure: number; treasureCap: number; shieldUntil: string | null } | null
}

const unexpected = (status?: number) => new ApiError('Réponse inattendue du serveur', status)

function parseHeroes(raw: unknown, status?: number): Record<HeroId, HeroState> {
  const heroes = {} as Record<HeroId, HeroState>
  for (const id of HERO_IDS) {
    const h = ((raw ?? {}) as Record<string, Partial<HeroState> | undefined>)[id]
    if (
      !h || !isCount(h.xp) || !isCount(h.level) || !isCount(h.cap) || !isCount(h.xpInLevel) || !isCount(h.xpForNext) || typeof h.blocked !== 'boolean' ||
      !isCount(h.respecCost) || !h.points || !isCount(h.points.total) || !isCount(h.points.spent) || !checkBuildShape(id, h.build).ok
    ) {
      throw unexpected(status)
    }
    heroes[id] = {
      xp: h.xp, level: h.level, cap: h.cap, xpInLevel: h.xpInLevel, xpForNext: h.xpForNext, blocked: h.blocked,
      build: h.build as HeroBuild, points: { total: h.points.total, spent: h.points.spent }, respecCost: h.respecCost,
    }
  }
  return heroes
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isPrice = (v: unknown): v is number | null => v === null || isCount(v)

function parseWorkshop(w: Partial<WorkshopInfo> | undefined, status?: number): WorkshopInfo {
  const wh = w?.warehouse
  const m = w?.mine
  if (
    !w || !isCount(w.miners) || !isCount(w.maxMiners) || !isPrice(w.minerPrice) || !isCount(w.lumberjacks) || !isCount(w.maxLumberjacks) ||
    !isPrice(w.lumberjackPrice) || !isCount(w.woodPerHour) || !isCount(w.stonePerHour) || !wh || !isCount(wh.level) || !isCount(wh.cap) ||
    !isPrice(wh.nextCap) || !isPrice(wh.price) || !m || !isCount(m.depth) || !isCount(m.cells) || !isCount(m.dug) || !isCount(m.stonePerCell) ||
    !isPrice(m.descentCost) || !isCount(m.atMs) || !isCount(w.nowMs) || !isCount(w.woodAtMs) || (m.status !== 'digging' && m.status !== 'finished' && m.status !== 'full')
  ) {
    throw unexpected(status)
  }
  return {
    nowMs: w.nowMs, woodAtMs: w.woodAtMs,
    miners: w.miners, maxMiners: w.maxMiners, minerPrice: w.minerPrice, lumberjacks: w.lumberjacks, maxLumberjacks: w.maxLumberjacks,
    lumberjackPrice: w.lumberjackPrice, warehouse: { level: wh.level, cap: wh.cap, nextCap: wh.nextCap, price: wh.price },
    mine: { depth: m.depth, cells: m.cells, dug: m.dug, stonePerCell: m.stonePerCell, status: m.status, descentCost: m.descentCost, atMs: m.atMs },
    woodPerHour: w.woodPerHour, stonePerHour: w.stonePerHour,
  }
}

export function parseProfile(body: unknown, status?: number): Profile {
  const p = (body ?? {}) as Partial<Profile>
  if (
    typeof p.username !== 'string' || !isHeroId(p.hero) || typeof p.gold !== 'number' || typeof p.trophies !== 'number' ||
    typeof p.wood !== 'number' || typeof p.stone !== 'number' || typeof p.newRaids !== 'number' || !isValidLevel(p.level)
  ) {
    throw unexpected(status)
  }
  // Champ absent (serveur d'avant) : on n'impose pas le tutoriel.
  const base = { ...(p.achievements ? { achievements: p.achievements } : {}), username: p.username, hero: p.hero, tutorialSeen: p.tutorialSeen !== false, newRaids: p.newRaids, gold: p.gold, wood: p.wood, stone: p.stone, workshop: parseWorkshop(p.workshop, status), heroes: parseHeroes(p.heroes, status), trophies: p.trophies, level: p.level }
  const admin = p.isAdmin === true ? { isAdmin: true, pendingFeedback: typeof p.pendingFeedback === 'number' ? p.pendingFeedback : 0 } : {}
  const c = p.castle
  if (c === null || c === undefined) return { ...base, ...admin, castle: null }
  if (typeof c.id !== 'string' || typeof c.treasure !== 'number' || typeof c.treasureCap !== 'number' || (c.shieldUntil !== null && typeof c.shieldUntil !== 'string')) {
    throw unexpected(status)
  }
  return { ...base, ...admin, castle: { id: c.id, treasure: c.treasure, treasureCap: c.treasureCap, shieldUntil: c.shieldUntil } }
}

export async function fetchProfile(token: string, fetchImpl: FetchFn = defaultFetch): Promise<Profile> {
  const { status, body } = await callApi(fetchImpl, '/api/profile', { headers: bearer(token) })
  return parseProfile(body, status)
}

// Monte le château d'un niveau (or, bois et pierre débités) ; renvoie le profil à jour. Un refus (pas assez d'or, de bois, de pierre,
// niveau maximum) est une ApiError (409) dont le message dit quoi faire.
export async function upgradeCastle(token: string, fetchImpl: FetchFn = defaultFetch): Promise<Profile> {
  const { status, body } = await callApi(fetchImpl, '/api/castle/upgrade', { method: 'POST', headers: bearer(token) })
  return parseProfile(body, status)
}

async function workshopAction(path: string, token: string, fetchImpl: FetchFn, payload?: unknown): Promise<Profile> {
  const { status, body } = await callApi(fetchImpl, `/api/workshop/${path}`, {
    method: 'POST',
    headers: payload === undefined ? bearer(token) : { 'content-type': 'application/json', ...bearer(token) },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  })
  return parseProfile(body, status)
}

// Atelier : embaucher un mineur ou un bûcheron, ouvrir la grille suivante de la mine, agrandir l'entrepôt (or débité). Même contrat que
// `upgradeCastle` : le profil à jour, ou une ApiError (409) qui dit ce qui manque.
export const hireWorker = (token: string, kind: 'miner' | 'lumberjack', fetchImpl: FetchFn = defaultFetch) => workshopAction('hire', token, fetchImpl, { kind })
export const descendMine = (token: string, fetchImpl: FetchFn = defaultFetch) => workshopAction('descend', token, fetchImpl)
export const upgradeWarehouse = (token: string, fetchImpl: FetchFn = defaultFetch) => workshopAction('warehouse', token, fetchImpl)

// Arbre de talents d'un héros : acheter un nœud, choisir ses compétences, tout remettre à zéro (de l'or). Même contrat que `upgradeCastle` :
// le profil à jour, ou une ApiError (409) dont le message dit pourquoi.
async function heroAction(token: string, hero: HeroId, path: string, method: 'POST' | 'PUT', payload: unknown, fetchImpl: FetchFn): Promise<Profile> {
  const { status, body } = await callApi(fetchImpl, `/api/heroes/${hero}/${path}`, {
    method,
    headers: payload === undefined ? bearer(token) : { 'content-type': 'application/json', ...bearer(token) },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  })
  return parseProfile(body, status)
}

export const buyHeroTalent = (token: string, hero: HeroId, id: string, fetchImpl: FetchFn = defaultFetch) =>
  heroAction(token, hero, 'talents', 'POST', { id }, fetchImpl)
export const refundHeroTalent = (token: string, hero: HeroId, id: string, fetchImpl: FetchFn = defaultFetch) =>
  heroAction(token, hero, 'refund', 'POST', { id }, fetchImpl)
export const equipHeroSkills = (token: string, hero: HeroId, slots: readonly number[], fetchImpl: FetchFn = defaultFetch) =>
  heroAction(token, hero, 'slots', 'PUT', { slots }, fetchImpl)
export const resetHeroTalents = (token: string, hero: HeroId, fetchImpl: FetchFn = defaultFetch) => heroAction(token, hero, 'reset', 'POST', undefined, fetchImpl)

// Choisit le héros des prochains raids ; renvoie celui que le serveur a retenu.
export async function setHero(token: string, hero: HeroId, fetchImpl: FetchFn = defaultFetch): Promise<HeroId> {
  const { status, body } = await callApi(fetchImpl, '/api/profile/hero', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...bearer(token) },
    body: JSON.stringify({ hero }),
  })
  const saved = (body as { hero?: unknown } | null)?.hero
  if (!isHeroId(saved)) throw new ApiError('Réponse inattendue du serveur', status)
  return saved
}

export async function markTutorialSeen(token: string, fetchImpl: FetchFn = defaultFetch): Promise<void> {
  await callApi(fetchImpl, '/api/profile/tutorial', { method: 'PUT', headers: bearer(token) })
}

export async function achievementAction(token: string, action: 'claim' | 'watched', id: string): Promise<Profile> {
  const path = action === 'claim' ? '/api/achievements/' + encodeURIComponent(id) + '/claim' : '/api/raids/' + encodeURIComponent(id) + '/watched'
  const { status, body } = await callApi(defaultFetch, path, { method: 'POST', headers: bearer(token) })
  return parseProfile(body, status)
}
