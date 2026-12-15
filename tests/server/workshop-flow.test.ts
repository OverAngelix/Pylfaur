import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { mineSeedOf } from '@pylfaur/sim'
import { AccountStore } from '../../server/src/accounts.ts'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, registerAccount } from './castle-helpers.ts'

const HOUR = 3_600_000
let clock = Date.UTC(2026, 5, 1, 12)
let db: ReturnType<typeof openDatabase>
let app: ReturnType<typeof buildApp>
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>

beforeEach(async () => {
  clock = Date.UTC(2026, 5, 1, 12)
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(clock) })
  for (const name of [ALICE, BOB]) tokens[name] = await registerAccount(app, name)
})
afterEach(() => app.close())

const call = (who: string, method: 'GET' | 'POST', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: bearer(tokens[who] as string), payload: payload as object })
const profile = async (who: string) => json(await call(who, 'GET', '/api/profile'))
const setGold = (who: string, gold: number) => db.prepare('UPDATE accounts SET gold = ? WHERE username = ?').run(gold, who)
const setShop = (who: string, fields: Record<string, number>) => {
  const sets = Object.keys(fields).map((k) => `${k} = ?`).join(', ')
  db.prepare(`UPDATE workshops SET ${sets} WHERE account_id = (SELECT id FROM accounts WHERE username = ?)`).run(...Object.values(fields), who)
}
const shop = (who: string) =>
  db.prepare('SELECT w.* FROM workshops w JOIN accounts a ON a.id = w.account_id WHERE a.username = ?').get(who) as Record<string, number | string>
const gold = (who: string) => (db.prepare('SELECT gold FROM accounts WHERE username = ?').get(who) as { gold: number }).gold
const hire = (who: string, kind: unknown) => call(who, 'POST', '/api/workshop/hire', { kind })

describe('l’Atelier d’un nouveau compte', () => {
  test('un mineur, un bûcheron, l’entrepôt de départ et la première grille', async () => {
    const p = await profile(ALICE)
    expect(p.workshop).toMatchObject({
      miners: 1, maxMiners: 3, minerPrice: 120, lumberjacks: 1, maxLumberjacks: 2, lumberjackPrice: 100,
      warehouse: { level: 1, cap: 400, nextCap: 800, price: 300 },
      mine: { depth: 1, cells: 36, dug: 0, stonePerCell: 2, status: 'digging', descentCost: 100 },
      woodPerHour: 6, stonePerHour: 8,
    })
  })

  test('la vue donne l’heure du serveur, les instants comptés et la graine de la grille', async () => {
    clock += 5 * HOUR + 7 * 60_000 // 7 minutes de trop : la fraction de case en cours reste « en cours »
    const w = (await profile(ALICE)).workshop
    expect(w.nowMs).toBe(clock)
    expect(w.mine.seed).toBe(mineSeedOf((db.prepare('SELECT id FROM accounts WHERE username = ?').get(ALICE) as { id: string }).id))
    expect(w.mine.dug).toBe(20)
    expect(w.mine.atMs).toBe(Date.UTC(2026, 5, 1, 12) + 5 * HOUR) // les 7 minutes ne sont pas comptées (une case : 15 min)
    expect(w.woodAtMs).toBe(Date.UTC(2026, 5, 1, 12) + 5 * HOUR) // ni pour le bois (une pièce : 10 min)
    expect((await profile(BOB)).workshop.mine.seed).not.toBe(w.mine.seed)
  })

  test('la ligne de l’Atelier existe dès la création du compte, la production part de là', () => {
    expect(shop(ALICE)).toMatchObject({ miners: 1, lumberjacks: 1, warehouse: 1, depth: 1, dug: 0, wood: 0, stone: 0, mine_at: new Date(clock).toISOString() })
  })

  test('lire le profil n’écrit rien', async () => {
    const before = shop(ALICE)
    clock += 7 * HOUR
    await profile(ALICE)
    expect(shop(ALICE)).toEqual(before)
  })

  test('chaque compte a son Atelier', async () => {
    setGold(ALICE, 1000)
    expect((await hire(ALICE, 'miner')).statusCode).toBe(200)
    expect((await profile(ALICE)).workshop.miners).toBe(2)
    expect((await profile(BOB)).workshop.miners).toBe(1)
  })

  test('un compte qui existait avant l’Atelier reçoit sa ligne à la première lecture', async () => {
    db.prepare('DELETE FROM workshops').run()
    expect((await profile(ALICE)).workshop).toMatchObject({ miners: 1, lumberjacks: 1 })
  })
})

describe('embaucher', () => {
  test('le deuxième mineur coûte 120 or : l’or est débité et la production est réglée au tarif d’avant', async () => {
    setGold(ALICE, 150)
    clock += 3 * HOUR // un mineur : 12 cases, 24 pierres ; un bûcheron : 18 bois
    const res = await hire(ALICE, 'miner')
    expect(res.statusCode).toBe(200)
    expect(json(res)).toMatchObject({ gold: 30, wood: 18, stone: 24 })
    expect(json(res).workshop).toMatchObject({ miners: 2, minerPrice: 180, stonePerHour: 16 })
    expect(gold(ALICE)).toBe(30)
    clock += HOUR // deux mineurs, 8 cases de plus
    expect((await profile(ALICE)).stone).toBe(24 + 16)
  })

  test('le bûcheron coûte 100 or et rapporte 6 bois de plus par heure', async () => {
    setGold(ALICE, 100)
    const res = await hire(ALICE, 'lumberjack')
    expect(res.statusCode).toBe(200)
    expect(json(res).workshop).toMatchObject({ lumberjacks: 2, woodPerHour: 12, lumberjackPrice: null })
    clock += HOUR
    expect((await profile(ALICE)).wood).toBe(12)
  })

  test('pas assez d’or : 409 avec le prix, rien n’est débité ni embauché', async () => {
    setGold(ALICE, 119)
    const res = await hire(ALICE, 'miner')
    expect(res.statusCode).toBe(409)
    expect(json(res)).toMatchObject({ code: 'not-enough-gold', needed: 120 })
    expect(json(res).error).toContain('120')
    expect(gold(ALICE)).toBe(119)
    expect(shop(ALICE).miners).toBe(1)
  })

  test('au maximum du niveau du château : 409, puis le niveau suivant en permet un de plus', async () => {
    setGold(ALICE, 100_000)
    for (let i = 0; i < 2; i++) expect((await hire(ALICE, 'miner')).statusCode).toBe(200)
    const full = await hire(ALICE, 'miner')
    expect(full.statusCode).toBe(409)
    expect(json(full).code).toBe('max-workers')
    expect(gold(ALICE)).toBe(100_000 - 120 - 180)
    db.prepare('UPDATE accounts SET level = 2 WHERE username = ?').run(ALICE)
    expect((await hire(ALICE, 'miner')).statusCode).toBe(200)
  })

  test('un type de travailleur inconnu : 400 ; sans compte : 401', async () => {
    expect((await hire(ALICE, 'wizard')).statusCode).toBe(400)
    expect((await hire(ALICE, undefined)).statusCode).toBe(400)
    expect((await app.inject({ method: 'POST', url: '/api/workshop/hire', payload: { kind: 'miner' } })).statusCode).toBe(401)
  })

  test('deux demandes en même temps pour le dernier travailleur permis n’en embauchent qu’un', async () => {
    setGold(ALICE, 100_000)
    setShop(ALICE, { lumberjacks: 1 })
    const answers = await Promise.all([hire(ALICE, 'lumberjack'), hire(ALICE, 'lumberjack')])
    expect(answers.map((a) => a.statusCode).sort()).toEqual([200, 409])
    expect(shop(ALICE).lumberjacks).toBe(2)
    expect(gold(ALICE)).toBe(100_000 - 100)
  })
})

describe('descendre dans la mine', () => {
  test('refusé tant que la grille n’est pas finie', async () => {
    setGold(ALICE, 1000)
    clock += 2 * HOUR
    const res = await call(ALICE, 'POST', '/api/workshop/descend')
    expect(res.statusCode).toBe(409)
    expect(json(res).code).toBe('mine-not-finished')
    expect(gold(ALICE)).toBe(1000)
  })

  test('grille finie : les mineurs attendent, puis 100 or ouvrent la grille de 7 × 7, plus riche', async () => {
    clock += 12 * HOUR
    let p = await profile(ALICE)
    expect(p.workshop.mine).toMatchObject({ depth: 1, dug: 36, status: 'finished' })
    expect(p.stone).toBe(72)
    clock += 100 * HOUR // ils n'ont rien creusé de plus pendant l'attente
    expect((await profile(ALICE)).stone).toBe(72)

    setGold(ALICE, 100)
    const res = await call(ALICE, 'POST', '/api/workshop/descend')
    expect(res.statusCode).toBe(200)
    p = json(res)
    expect(p.gold).toBe(0)
    expect(p.stone).toBe(72)
    expect(p.workshop.mine).toMatchObject({ depth: 2, cells: 49, dug: 0, stonePerCell: 3, status: 'digging', descentCost: 400 })
    clock += HOUR
    expect((await profile(ALICE)).stone).toBe(72 + 4 * 3)
  })

  test('grille finie mais pas assez d’or : 409 avec le prix', async () => {
    clock += 12 * HOUR
    setGold(ALICE, 99)
    const res = await call(ALICE, 'POST', '/api/workshop/descend')
    expect(res.statusCode).toBe(409)
    expect(json(res)).toMatchObject({ code: 'not-enough-gold', needed: 100 })
    expect(shop(ALICE).depth).toBe(1)
  })

  test('tout au fond de la mine : 409', async () => {
    setShop(ALICE, { depth: 20, dug: 144 })
    setGold(ALICE, 1_000_000)
    const res = await call(ALICE, 'POST', '/api/workshop/descend')
    expect(res.statusCode).toBe(409)
    expect(json(res).code).toBe('max-depth')
  })

  test('deux demandes en même temps ne descendent qu’une fois', async () => {
    clock += 12 * HOUR
    setGold(ALICE, 100_000)
    await profile(ALICE)
    const answers = await Promise.all([call(ALICE, 'POST', '/api/workshop/descend'), call(ALICE, 'POST', '/api/workshop/descend')])
    expect(answers.map((a) => a.statusCode).sort()).toEqual([200, 409])
    expect(shop(ALICE).depth).toBe(2)
    expect(gold(ALICE)).toBe(100_000 - 100)
  })
})

describe('entrepôt', () => {
  test('300 or pour passer à 800 de capacité : la production d’avant est réglée avec l’ancienne capacité', async () => {
    setGold(ALICE, 300)
    clock += 100 * HOUR // plein : 400 bois
    const res = await call(ALICE, 'POST', '/api/workshop/warehouse')
    expect(res.statusCode).toBe(200)
    expect(json(res).wood).toBe(400)
    expect(json(res).workshop.warehouse).toMatchObject({ level: 2, cap: 800, nextCap: 1400, price: 800 })
    clock += 10 * HOUR
    expect((await profile(ALICE)).wood).toBe(460)
  })

  test('un entrepôt plein arrête les mineurs, et agrandir leur rend de la place sans rattrapage', async () => {
    setShop(ALICE, { stone: 399 })
    clock += 5 * HOUR
    const full = await profile(ALICE)
    expect(full.stone).toBe(399)
    expect(full.workshop.mine.status).toBe('full')
    setGold(ALICE, 300)
    expect((await call(ALICE, 'POST', '/api/workshop/warehouse')).statusCode).toBe(200)
    clock += HOUR
    expect((await profile(ALICE)).stone).toBe(399 + 8)
  })

  test('pas assez d’or : 409 ; entrepôt au maximum : 409', async () => {
    setGold(ALICE, 299)
    const poor = await call(ALICE, 'POST', '/api/workshop/warehouse')
    expect(poor.statusCode).toBe(409)
    expect(json(poor)).toMatchObject({ code: 'not-enough-gold', needed: 300 })
    setShop(ALICE, { warehouse: 10 })
    setGold(ALICE, 1_000_000)
    const max = await call(ALICE, 'POST', '/api/workshop/warehouse')
    expect(max.statusCode).toBe(409)
    expect(json(max).code).toBe('max-warehouse')
  })

  test('sans compte : 401', async () => {
    for (const url of ['/api/workshop/descend', '/api/workshop/warehouse']) {
      expect((await app.inject({ method: 'POST', url })).statusCode).toBe(401)
    }
  })
})

describe('stock et dépenses', () => {
  test('adjust : ajoute au stock après avoir réglé la production, et refuse de passer sous zéro', () => {
    const accounts = new AccountStore(db, () => new Date(clock))
    const id = (db.prepare('SELECT id FROM accounts WHERE username = ?').get(ALICE) as { id: string }).id
    clock += 2 * HOUR
    expect(accounts.workshop.adjust(id, 5, 5)).toEqual({ wood: 17, stone: 21 })
    expect(() => accounts.workshop.adjust(id, -18, 0)).toThrow(RangeError)
    expect(accounts.workshop.stock(id)).toEqual({ wood: 17, stone: 21 })
  })

  test('un butin au-dessus de l’entrepôt n’est pas rogné, mais plus rien ne se produit au-dessus', () => {
    const accounts = new AccountStore(db, () => new Date(clock))
    const id = (db.prepare('SELECT id FROM accounts WHERE username = ?').get(ALICE) as { id: string }).id
    accounts.workshop.adjust(id, 500, 0)
    clock += 10 * HOUR
    expect(accounts.workshop.stock(id).wood).toBe(500)
  })
})
