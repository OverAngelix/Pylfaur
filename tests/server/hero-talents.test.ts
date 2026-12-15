import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { DEFAULT_BUILD, HEROES, HERO_IDS, HERO_SKILLS, RESPEC_GOLD_PER_SKILL, TALENTS, isSealed } from '@pylfaur/sim'
import type { CastlePlan } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { HeroStore } from '../../server/src/hero-store.ts'
import { ALICE, BOB, bearer, castleWithObstacles, diagonalProof, registerAccount, roomOf } from './castle-helpers.ts'
import { playLikeClient } from './client-play.ts'

let db: ReturnType<typeof openDatabase>
let app: ReturnType<typeof buildApp>
let heroes: HeroStore
const clock = Date.UTC(2026, 5, 1, 12, 0, 0)
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>
const idOf = (name: string) => (db.prepare('SELECT id FROM accounts WHERE username = ?').get(name) as { id: string }).id
const setGold = (name: string, gold: number) => db.prepare('UPDATE accounts SET gold = ? WHERE username = ?').run(gold, name)
const gold = (name: string) => (db.prepare('SELECT gold FROM accounts WHERE username = ?').get(name) as { gold: number }).gold
// Un niveau de héros de plus : 2 points. 52 d'expérience pour le niveau 2, puis 64, 76… (voir `xpToNext`).
const levelUp = (name: string, hero: 'sword' | 'archer' | 'mage', xp: number) => heroes.addXp(idOf(name), hero, xp)

beforeEach(async () => {
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(clock) })
  heroes = new HeroStore(db)
  for (const name of [ALICE, BOB]) tokens[name] = await registerAccount(app, name)
})
afterEach(() => app.close())

const call = (who: string | null, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: who ? bearer(tokens[who] as string) : {}, payload: payload as object })
const buy = (who: string | null, hero: string, id: unknown) => call(who, 'POST', `/api/heroes/${hero}/talents`, { id })
const profile = async (who: string) => json(await call(who, 'GET', '/api/profile'))

describe('le profil décrit chaque héros', () => {
  test('niveau, build, points gagnés et dépensés, prix de la remise à zéro', async () => {
    const p = await profile(BOB)
    for (const hero of HERO_IDS) {
      expect(p.heroes[hero]).toMatchObject({ level: 1, build: DEFAULT_BUILD, points: { total: 2, spent: 0 }, respecCost: 0 })
    }
    await buy(BOB, 'mage', 'hp1')
    expect((await profile(BOB)).heroes.mage).toMatchObject({ build: { slots: [0, 0, 0], talents: ['hp1'] }, points: { total: 2, spent: 2 }, respecCost: 100 })
    expect((await profile(BOB)).heroes.sword.points.spent).toBe(0)
  })
})

describe('POST /api/heroes/:hero/talents : acheter', () => {
  test('un nœud qui touche le moyeu ou une compétence de base, avec des points : acheté, profil à jour', async () => {
    const res = await buy(BOB, 'archer', 's2cd1')
    expect(res.statusCode).toBe(200)
    expect(json(res).heroes.archer).toMatchObject({ build: { talents: ['s2cd1'] }, points: { total: 2, spent: 2 } })
    expect(heroes.get(idOf(BOB), 'archer').talents).toEqual(['s2cd1'])
  })

  test('chaque héros a son arbre, chaque compte le sien', async () => {
    await buy(BOB, 'archer', 'hp1')
    expect(heroes.get(idOf(BOB), 'sword')).toEqual(DEFAULT_BUILD)
    expect(heroes.get(idOf(ALICE), 'archer')).toEqual(DEFAULT_BUILD)
  })

  test('pas assez de points : 409, rien n’est acheté ; un niveau de plus donne 2 points', async () => {
    await buy(BOB, 'sword', 'hp1')
    const poor = await buy(BOB, 'sword', 'hp2')
    expect(poor.statusCode).toBe(409)
    expect(json(poor).code).toBe('not-enough-points')
    expect(heroes.get(idOf(BOB), 'sword').talents).toEqual(['hp1'])
    levelUp(BOB, 'sword', 60) // niveau 2 : 4 points
    expect((await buy(BOB, 'sword', 'hp2')).statusCode).toBe(200)
    expect((await profile(BOB)).heroes.sword.points).toEqual({ total: 4, spent: 4 })
  })

  test('un nœud qui ne touche rien d’acquis : 409, il faut tracer le chemin depuis le centre', async () => {
    levelUp(BOB, 'sword', 2000)
    const res = await buy(BOB, 'sword', 'hp5')
    expect(res.statusCode).toBe(409)
    expect(json(res)).toMatchObject({ code: 'not-linked' })
    expect(json(res).error).toContain('chemin')
  })

  test('déjà acquis : 409 ; compétence qui n’existe pas encore : 409 ; talent inconnu : 404 ; sans identifiant : 400', async () => {
    levelUp(BOB, 'sword', 2000)
    await buy(BOB, 'sword', 'hp1')
    expect(json(await buy(BOB, 'sword', 'hp1')).code).toBe('owned')
    await buy(BOB, 'sword', 's2cd1')
    await buy(BOB, 'sword', 's2cd2')
    const sealed = await buy(BOB, 'sword', 's2u1')
    expect([sealed.statusCode, json(sealed).code]).toEqual([409, 'sealed'])
    expect((await buy(BOB, 'sword', 'nope')).statusCode).toBe(404)
    expect((await buy(BOB, 'sword', undefined)).statusCode).toBe(400)
    expect((await buy(BOB, 'sword', 42)).statusCode).toBe(400)
  })

  test('héros inconnu : 404 ; sans compte : 401', async () => {
    expect((await buy(BOB, 'dragon', 'hp1')).statusCode).toBe(404)
    expect((await buy(null, 'sword', 'hp1')).statusCode).toBe(401)
  })

  test('deux demandes en même temps pour le dernier achat possible : une seule passe', async () => {
    const answers = await Promise.all([buy(BOB, 'mage', 'hp1'), buy(BOB, 'mage', 'dmg1')])
    expect(answers.map((a) => a.statusCode).sort()).toEqual([200, 409])
    expect(heroes.get(idOf(BOB), 'mage').talents).toHaveLength(1)
  })

  test('le plafond du château limite le niveau, donc les points : même avec beaucoup d’expérience', async () => {
    levelUp(BOB, 'sword', 100_000)
    expect((await profile(BOB)).heroes.sword).toMatchObject({ level: 5, points: { total: 10, spent: 0 } })
    for (const id of ['hp1', 'hp2', 'hp3', 'hp4', 'hp5']) expect((await buy(BOB, 'sword', id)).statusCode, id).toBe(200)
    const sixth = await buy(BOB, 'sword', 'hp6')
    expect(json(sixth).code).toBe('not-enough-points')
    db.prepare('UPDATE accounts SET level = 2 WHERE username = ?').run(BOB)
    expect((await buy(BOB, 'sword', 'hp6')).statusCode).toBe(200)
  })

  test('l’arbre acheté change le raid : le serveur joue le héros avec ses talents', async () => {
    levelUp(BOB, 'sword', 60)
    await buy(BOB, 'sword', 'hp1')
    await buy(BOB, 'sword', 'hp2')
    const castle = json(await call(ALICE, 'POST', '/api/castles', { plan: castleWithObstacles(), proof: diagonalProof() })).id
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    expect(started.build.talents).toEqual(['hp1', 'hp2'])
    const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, () => ({ mx: 127, my: 127, attack: false }), 'sword', started.build)
    const done = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay, claimed: played.claimed })
    expect(done.statusCode).toBe(200)
    expect(json(done).match).toBe(true)
    expect(played.claimed.hp).toBeGreaterThan(HEROES.sword.maxHp)
  })
})

describe('PUT /api/heroes/:hero/slots : équiper', () => {
  // Les compétences nouvelles arrivent héros par héros : on en ajoute une à la volée pour vérifier la route, puis on la retire.
  const options = () => HERO_SKILLS.sword[0] as unknown as unknown[]
  afterEach(() => {
    options().length = 1
  })
  const equip = (who: string | null, hero: string, slots: unknown) => call(who, 'PUT', `/api/heroes/${hero}/slots`, { slots })

  test('les compétences de base sont équipées au départ et peuvent l’être à nouveau', async () => {
    const res = await equip(BOB, 'sword', [0, 0, 0])
    expect(res.statusCode).toBe(200)
    expect(json(res).heroes.sword.build.slots).toEqual([0, 0, 0])
  })

  test('une compétence pas débloquée, ou qui n’existe pas : 409, le choix précédent reste', async () => {
    for (const slots of [[1, 0, 0], [0, 2, 0], [-1, 0, 0], [0, 0], 'a', null]) {
      const res = await equip(BOB, 'sword', slots)
      expect(res.statusCode, JSON.stringify(slots)).toBe(409)
      expect(json(res).code).toBe('invalid-slots')
    }
    expect(heroes.get(idOf(BOB), 'sword')).toEqual(DEFAULT_BUILD)
  })

  test('débloquée dans l’arbre, la compétence s’équipe, et les talents achetés restent', async () => {
    options().push({ ...HEROES.sword.skills[0], id: 'bulwark' })
    expect(isSealed('sword', TALENTS.sword.find((n) => n.id === 's1u1')!)).toBe(false)
    levelUp(BOB, 'sword', 1100) // niveau 10 : 20 points
    for (const id of ['s1cd1', 's1cd2', 's1u1']) expect((await buy(BOB, 'sword', id)).statusCode, id).toBe(200)
    expect((await equip(BOB, 'sword', [1, 0, 0])).statusCode).toBe(200)
    expect(heroes.get(idOf(BOB), 'sword')).toEqual({ slots: [1, 0, 0], talents: ['s1cd1', 's1cd2', 's1u1'] })
    // Revenir à la compétence de base.
    expect((await equip(BOB, 'sword', [0, 0, 0])).statusCode).toBe(200)
    expect(heroes.get(idOf(BOB), 'sword').talents).toHaveLength(3)
  })

  test('héros inconnu : 404 ; sans compte : 401', async () => {
    expect((await equip(BOB, 'dragon', [0, 0, 0])).statusCode).toBe(404)
    expect((await equip(null, 'sword', [0, 0, 0])).statusCode).toBe(401)
  })
})

describe('POST /api/heroes/:hero/reset : remettre l’arbre à zéro', () => {
  const reset = (who: string | null, hero: string) => call(who, 'POST', `/api/heroes/${hero}/reset`)

  test('rien à rendre : 409, rien n’est débité', async () => {
    setGold(BOB, 500)
    const res = await reset(BOB, 'sword')
    expect(res.statusCode).toBe(409)
    expect(json(res).code).toBe('nothing-to-reset')
    expect(gold(BOB)).toBe(500)
  })

  test('100 or au minimum : l’or est débité, les points sont rendus, l’arbre est vide', async () => {
    levelUp(BOB, 'sword', 60)
    await buy(BOB, 'sword', 'hp1')
    await buy(BOB, 'sword', 'hp2')
    setGold(BOB, 250)
    const res = await reset(BOB, 'sword')
    expect(res.statusCode).toBe(200)
    expect(json(res).gold).toBe(250 - RESPEC_GOLD_PER_SKILL)
    expect(json(res).heroes.sword).toMatchObject({ build: DEFAULT_BUILD, points: { total: 4, spent: 0 }, respecCost: 0 })
    expect(heroes.get(idOf(BOB), 'sword')).toEqual(DEFAULT_BUILD)
    expect((await buy(BOB, 'sword', 'dmg1')).statusCode).toBe(200)
  })

  test('pas assez d’or : 409 avec le prix, l’arbre est gardé', async () => {
    await buy(BOB, 'archer', 'hp1')
    setGold(BOB, 99)
    const res = await reset(BOB, 'archer')
    expect(res.statusCode).toBe(409)
    expect(json(res)).toMatchObject({ code: 'not-enough-gold', needed: 100 })
    expect(json(res).error).toContain('100')
    expect(heroes.get(idOf(BOB), 'archer').talents).toEqual(['hp1'])
    expect(gold(BOB)).toBe(99)
  })

  test('chaque héros se remet à zéro seul', async () => {
    await buy(BOB, 'archer', 'hp1')
    await buy(BOB, 'mage', 'hp1')
    setGold(BOB, 1000)
    await reset(BOB, 'archer')
    expect(heroes.get(idOf(BOB), 'archer')).toEqual(DEFAULT_BUILD)
    expect(heroes.get(idOf(BOB), 'mage').talents).toEqual(['hp1'])
  })

  test('deux demandes en même temps ne coûtent qu’une fois', async () => {
    await buy(BOB, 'mage', 'hp1')
    setGold(BOB, 1000)
    const answers = await Promise.all([reset(BOB, 'mage'), reset(BOB, 'mage')])
    expect(answers.map((a) => a.statusCode).sort()).toEqual([200, 409])
    expect(gold(BOB)).toBe(900)
  })

  test('héros inconnu : 404 ; sans compte : 401', async () => {
    expect((await reset(BOB, 'dragon')).statusCode).toBe(404)
    expect((await reset(null, 'sword')).statusCode).toBe(401)
  })
})

describe('HeroStore : un arbre devenu invalide', () => {
  test('une ligne qui ne passe plus la validation redonne le build de base, et la remise à zéro la nettoie sans rien débiter', async () => {
    const id = idOf(BOB)
    db.prepare('INSERT INTO hero_builds (account_id, hero, slots, talents) VALUES (?, ?, ?, ?)').run(id, 'sword', '[0,0,0]', '["hp5"]')
    expect(heroes.get(id, 'sword')).toEqual(DEFAULT_BUILD)
    setGold(BOB, 300)
    const res = await call(BOB, 'POST', '/api/heroes/sword/reset')
    expect(res.statusCode).toBe(409)
    expect(gold(BOB)).toBe(300)
    expect(db.prepare('SELECT COUNT(*) AS n FROM hero_builds').get()).toEqual({ n: 0 })
  })
})
