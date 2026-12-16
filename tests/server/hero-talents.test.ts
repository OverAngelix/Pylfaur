import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { DEFAULT_BUILD, HEROES, HERO_IDS, HERO_SKILLS, REPLAY_VERSION, RESPEC_GOLD_PER_SKILL, TALENTS, isSealed } from '@pylfaur/sim'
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
// Un niveau de héros de plus : 4 points. 52 d'expérience pour le niveau 2, puis 64, 76… (voir `xpToNext`).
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
      expect(p.heroes[hero]).toMatchObject({ level: 1, build: DEFAULT_BUILD, points: { total: 4, spent: 0 }, respecCost: 0 })
    }
    await buy(BOB, 'mage', 'g0L0')
    expect((await profile(BOB)).heroes.mage).toMatchObject({ build: { slots: [0, 0, 0], talents: ['g0L0'] }, points: { total: 4, spent: 2 }, respecCost: 100 })
    expect((await profile(BOB)).heroes.sword.points.spent).toBe(0)
  })
})

describe('POST /api/heroes/:hero/talents : acheter', () => {
  test('un nœud qui touche le moyeu ou une compétence de base, avec des points : acheté, profil à jour', async () => {
    const res = await buy(BOB, 'archer', 'volley.cd')
    expect(res.statusCode).toBe(200)
    expect(json(res).heroes.archer).toMatchObject({ build: { talents: ['volley.cd'] }, points: { total: 4, spent: 2 } })
    expect(heroes.get(idOf(BOB), 'archer').talents).toEqual(['volley.cd'])
  })

  test('chaque héros a son arbre, chaque compte le sien', async () => {
    await buy(BOB, 'archer', 'g0L0')
    expect(heroes.get(idOf(BOB), 'sword')).toEqual(DEFAULT_BUILD)
    expect(heroes.get(idOf(ALICE), 'archer')).toEqual(DEFAULT_BUILD)
  })

  test('pas assez de points : 409, rien n’est acheté ; un niveau de plus donne 4 points', async () => {
    await buy(BOB, 'sword', 'g0R0')
    await buy(BOB, 'sword', 'g0R1')
    const poor = await buy(BOB, 'sword', 'g0R2')
    expect(poor.statusCode).toBe(409)
    expect(json(poor).code).toBe('not-enough-points')
    expect(heroes.get(idOf(BOB), 'sword').talents).toEqual(['g0R0', 'g0R1'])
    levelUp(BOB, 'sword', 60) // niveau 2 : 8 points
    expect((await buy(BOB, 'sword', 'g0R2')).statusCode).toBe(200)
    expect((await profile(BOB)).heroes.sword.points).toEqual({ total: 8, spent: 7 })
  })

  test('un nœud qui ne touche rien d’acquis : 409, il faut tracer le chemin depuis le centre', async () => {
    levelUp(BOB, 'sword', 2000)
    const res = await buy(BOB, 'sword', 'whirlwind.p1')
    expect(res.statusCode).toBe(409)
    expect(json(res)).toMatchObject({ code: 'not-linked' })
    expect(json(res).error).toContain('chemin')
  })

  test('déjà acquis : 409 ; compétence qui n’existe pas encore : 409 ; talent inconnu : 404 ; sans identifiant : 400', async () => {
    levelUp(BOB, 'sword', 2000)
    await buy(BOB, 'sword', 'g0R0')
    expect(json(await buy(BOB, 'sword', 'g0R0')).code).toBe('owned')
    const sealed = await buy(BOB, 'sword', 'whirlwind.k1')
    expect([sealed.statusCode, json(sealed).code]).toEqual([409, 'sealed'])
    expect((await buy(BOB, 'sword', 'nope')).statusCode).toBe(404)
    expect((await buy(BOB, 'sword', undefined)).statusCode).toBe(400)
    expect((await buy(BOB, 'sword', 42)).statusCode).toBe(400)
  })

  test('héros inconnu : 404 ; sans compte : 401', async () => {
    expect((await buy(BOB, 'dragon', 'g0R0')).statusCode).toBe(404)
    expect((await buy(null, 'sword', 'g0R0')).statusCode).toBe(401)
  })

  test('deux demandes en même temps pour le dernier achat possible : une seule passe', async () => {
    await buy(BOB, 'mage', 'g0L0')
    const answers = await Promise.all([buy(BOB, 'mage', 'g0R0'), buy(BOB, 'mage', 'g1L0')])
    expect(answers.map((a) => a.statusCode).sort()).toEqual([200, 409])
    expect(heroes.get(idOf(BOB), 'mage').talents).toHaveLength(2)
  })

  test('le plafond du château limite le niveau, donc les points : même avec beaucoup d’expérience', async () => {
    levelUp(BOB, 'sword', 100_000)
    expect((await profile(BOB)).heroes.sword).toMatchObject({ level: 5, points: { total: 20, spent: 0 } })
    // 2 + 2 + 3 + 4 + 2 + 2 + 3 + 2 = 20 points.
    for (const id of ['g0R0', 'g0R1', 'g0R2', 'gk0R', 'g0L0', 'g0L1', 'g0L2', 'whirlwind.cd']) expect((await buy(BOB, 'sword', id)).statusCode, id).toBe(200)
    const more = await buy(BOB, 'sword', 'whirlwind.p1')
    expect(json(more).code).toBe('not-enough-points')
    db.prepare('UPDATE accounts SET level = 2 WHERE username = ?').run(BOB)
    expect((await buy(BOB, 'sword', 'whirlwind.p1')).statusCode).toBe(200)
  })

  test('l’arbre acheté change le raid : le serveur joue le héros avec ses talents', async () => {
    levelUp(BOB, 'sword', 60)
    await buy(BOB, 'sword', 'g0R0')
    await buy(BOB, 'sword', 'g0R1')
    const castle = json(await call(ALICE, 'POST', '/api/castles', { plan: castleWithObstacles(), proof: diagonalProof() })).id
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    expect(started.build.talents).toEqual(['g0R0', 'g0R1'])
    const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, () => ({ mx: 127, my: 127, attack: false }), 'sword', started.build)
    const done = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay, claimed: played.claimed })
    expect(done.statusCode).toBe(200)
    expect(json(done).match).toBe(true)
    expect(played.claimed.hp).toBeGreaterThan(HEROES.sword.maxHp)
  })
})

describe('POST /api/heroes/:hero/refund : rembourser un nœud', () => {
  const refund = (who: string | null, hero: string, id: unknown) => call(who, 'POST', `/api/heroes/${hero}/refund`, { id })

  test('le nœud est rendu : 10 or par point, les points reviennent, le profil est à jour', async () => {
    levelUp(BOB, 'sword', 60)
    await buy(BOB, 'sword', 'g0R0')
    await buy(BOB, 'sword', 'g0R1')
    setGold(BOB, 100)
    const res = await refund(BOB, 'sword', 'g0R1')
    expect(res.statusCode).toBe(200)
    expect(json(res).gold).toBe(80)
    expect(json(res).heroes.sword).toMatchObject({ build: { talents: ['g0R0'] }, points: { total: 8, spent: 2 } })
    expect(heroes.get(idOf(BOB), 'sword').talents).toEqual(['g0R0'])
    expect((await buy(BOB, 'sword', 'g0R1')).statusCode).toBe(200)
  })

  test('un nœud dont d’autres dépendent : 409, rien n’est débité', async () => {
    levelUp(BOB, 'sword', 60)
    await buy(BOB, 'sword', 'g0R0')
    await buy(BOB, 'sword', 'g0R1')
    setGold(BOB, 500)
    const res = await refund(BOB, 'sword', 'g0R0')
    expect(res.statusCode).toBe(409)
    expect(json(res).code).toBe('needed')
    expect(gold(BOB)).toBe(500)
    expect(heroes.get(idOf(BOB), 'sword').talents).toEqual(['g0R0', 'g0R1'])
  })

  test('pas assez d’or : 409 avec le prix, rien n’est changé', async () => {
    await buy(BOB, 'sword', 'g0R0')
    setGold(BOB, 19)
    const res = await refund(BOB, 'sword', 'g0R0')
    expect(res.statusCode).toBe(409)
    expect(json(res)).toMatchObject({ code: 'not-enough-gold', needed: 20 })
    expect(gold(BOB)).toBe(19)
    expect(heroes.get(idOf(BOB), 'sword').talents).toEqual(['g0R0'])
  })

  test('un nœud qu’on n’a pas : 409 ; inconnu : 404 ; sans identifiant : 400 ; héros inconnu : 404 ; sans compte : 401', async () => {
    setGold(BOB, 500)
    expect((await refund(BOB, 'sword', 'g0R0')).statusCode).toBe(409)
    expect((await refund(BOB, 'sword', 'nope')).statusCode).toBe(404)
    expect((await refund(BOB, 'sword', undefined)).statusCode).toBe(400)
    expect((await refund(BOB, 'dragon', 'g0R0')).statusCode).toBe(404)
    expect((await refund(null, 'sword', 'g0R0')).statusCode).toBe(401)
    expect(gold(BOB)).toBe(500)
  })

  test('rembourser la compétence équipée rééquipe celle de base', async () => {
    levelUp(BOB, 'archer', 1100)
    for (const id of ['roll.cd', 'roll.p1', 'retreat']) expect((await buy(BOB, 'archer', id)).statusCode, id).toBe(200)
    expect((await call(BOB, 'PUT', '/api/heroes/archer/slots', { slots: [1, 0, 0] })).statusCode).toBe(200)
    setGold(BOB, 100)
    const res = await refund(BOB, 'archer', 'retreat')
    expect(res.statusCode).toBe(200)
    expect(heroes.get(idOf(BOB), 'archer')).toEqual({ slots: [0, 0, 0], talents: ['roll.cd', 'roll.p1'] })
  })

  test('deux demandes en même temps pour le même nœud ne coûtent qu’une fois', async () => {
    await buy(BOB, 'sword', 'g0R0')
    setGold(BOB, 100)
    const answers = await Promise.all([refund(BOB, 'sword', 'g0R0'), refund(BOB, 'sword', 'g0R0')])
    expect(answers.map((a) => a.statusCode).sort()).toEqual([200, 409])
    expect(gold(BOB)).toBe(80)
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
    options().push({ ...HEROES.sword.skills[0], id: 'quake' })
    expect(isSealed('sword', TALENTS.sword.find((n) => n.id === 'quake')!)).toBe(false)
    levelUp(BOB, 'sword', 1100) // niveau 10 : 40 points
    for (const id of ['whirlwind.cd', 'whirlwind.p1', 'whirlwind.nA', 'quake']) expect((await buy(BOB, 'sword', id)).statusCode, id).toBe(200)
    expect((await equip(BOB, 'sword', [1, 0, 0])).statusCode).toBe(200)
    expect(heroes.get(idOf(BOB), 'sword')).toEqual({ slots: [1, 0, 0], talents: ['quake', 'whirlwind.cd', 'whirlwind.nA', 'whirlwind.p1'] })
    // Revenir à la compétence de base.
    expect((await equip(BOB, 'sword', [0, 0, 0])).statusCode).toBe(200)
    expect(heroes.get(idOf(BOB), 'sword').talents).toHaveLength(4)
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
    await buy(BOB, 'sword', 'g0R0')
    await buy(BOB, 'sword', 'g0R1')
    setGold(BOB, 250)
    const res = await reset(BOB, 'sword')
    expect(res.statusCode).toBe(200)
    expect(json(res).gold).toBe(250 - RESPEC_GOLD_PER_SKILL)
    expect(json(res).heroes.sword).toMatchObject({ build: DEFAULT_BUILD, points: { total: 8, spent: 0 }, respecCost: 0 })
    expect(heroes.get(idOf(BOB), 'sword')).toEqual(DEFAULT_BUILD)
    expect((await buy(BOB, 'sword', 'g1L0')).statusCode).toBe(200)
  })

  test('pas assez d’or : 409 avec le prix, l’arbre est gardé', async () => {
    await buy(BOB, 'archer', 'g0L0')
    setGold(BOB, 99)
    const res = await reset(BOB, 'archer')
    expect(res.statusCode).toBe(409)
    expect(json(res)).toMatchObject({ code: 'not-enough-gold', needed: 100 })
    expect(json(res).error).toContain('100')
    expect(heroes.get(idOf(BOB), 'archer').talents).toEqual(['g0L0'])
    expect(gold(BOB)).toBe(99)
  })

  test('chaque héros se remet à zéro seul', async () => {
    await buy(BOB, 'archer', 'g0L0')
    await buy(BOB, 'mage', 'g0L0')
    setGold(BOB, 1000)
    await reset(BOB, 'archer')
    expect(heroes.get(idOf(BOB), 'archer')).toEqual(DEFAULT_BUILD)
    expect(heroes.get(idOf(BOB), 'mage').talents).toEqual(['g0L0'])
  })

  test('deux demandes en même temps ne coûtent qu’une fois', async () => {
    await buy(BOB, 'mage', 'g0L0')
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

describe('publier son château avec son héros et son build', () => {
  const OWN = { slots: [0, 0, 0], talents: ['g0R0'] }
  const proofWith = (build?: unknown, hero = 'sword') => ({ ...diagonalProof(), version: REPLAY_VERSION, hero, ...(build ? { build } : {}) })
  const publish = (proof: unknown) => call(BOB, 'POST', '/api/castles', { plan: castleWithObstacles(), proof })

  test('sans build, la preuve de base est acceptée comme avant', async () => {
    expect((await publish(diagonalProof())).statusCode).toBe(201)
  })

  test('avec un build, la preuve doit annoncer celui du compte', async () => {
    await buy(BOB, 'sword', 'g0R0')
    const ok = await publish(proofWith(OWN))
    expect(ok.statusCode).toBe(201)
  })

  test('une preuve sans le build du compte est refusée : il faut refaire le test avec son héros', async () => {
    await buy(BOB, 'sword', 'g0R0')
    const res = await publish(proofWith())
    expect(res.statusCode).toBe(400)
    expect(json(res).reason).toBe('build-mismatch')
    expect(json(res).error).toContain('build actuel')
  })

  test('une preuve avec un build que le compte n’a pas est refusée', async () => {
    const res = await publish(proofWith(OWN))
    expect(res.statusCode).toBe(400)
    expect(json(res).reason).toBe('build-mismatch')
    expect(await call(BOB, 'GET', '/api/castles/mine')).toMatchObject({ statusCode: 404 })
  })

  test('le build compte pour le héros de la preuve : celui d’un autre héros ne convient pas', async () => {
    await buy(BOB, 'archer', 'g0L0')
    const res = await publish(proofWith({ slots: [0, 0, 0], talents: ['g0L0'] }, 'sword'))
    expect(res.statusCode).toBe(400)
    expect(json(res).reason).toBe('build-mismatch')
  })
})

describe('HeroStore : un arbre devenu invalide', () => {
  test('une ligne qui ne passe plus la validation redonne le build de base, et la remise à zéro la nettoie sans rien débiter', async () => {
    const id = idOf(BOB)
    db.prepare('INSERT INTO hero_builds (account_id, hero, slots, talents) VALUES (?, ?, ?, ?)').run(id, 'sword', '[0,0,0]', '["whirlwind.p1"]')
    expect(heroes.get(id, 'sword')).toEqual(DEFAULT_BUILD)
    setGold(BOB, 300)
    const res = await call(BOB, 'POST', '/api/heroes/sword/reset')
    expect(res.statusCode).toBe(409)
    expect(gold(BOB)).toBe(300)
    expect(db.prepare('SELECT COUNT(*) AS n FROM hero_builds').get()).toEqual({ n: 0 })
  })
})
