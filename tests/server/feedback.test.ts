import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { cleanContext } from '../../server/src/feedback-store.ts'
import { adminPolicy, parseAdmins } from '../../server/src/feedback.ts'
import { ALICE, BOB, bearer, registerAccount } from './castle-helpers.ts'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const ADMIN = 'overangelix'
let clock = Date.UTC(2026, 5, 1, 12)
let db: ReturnType<typeof openDatabase>
let app: ReturnType<typeof buildApp>
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>

beforeEach(async () => {
  clock = Date.UTC(2026, 5, 1, 12)
  db = openDatabase(':memory:')
  // Le pseudo admin est donné avec une autre casse que celle du compte : la comparaison l'ignore.
  app = buildApp({ db, now: () => new Date(clock), adminUsernames: ['OverAngelix'] })
  for (const name of [ALICE, BOB, ADMIN]) tokens[name] = await registerAccount(app, name)
})
afterEach(() => app.close())

const call = (who: string | null, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: who ? bearer(tokens[who] as string) : {}, payload: payload as object })
const send = (who: string, message = 'Le bouton Descendre ne répond pas.', extra: object = {}) =>
  call(who, 'POST', '/api/feedback', { category: 'bug', message, ...extra })
const list = async (query = '') => json(await call(ADMIN, 'GET', `/api/admin/feedback${query}`))

describe('POST /api/feedback', () => {
  test('un retour est enregistré avec sa catégorie, son message et son contexte', async () => {
    const res = await send(ALICE, '  Le bouton Descendre ne répond pas.  ', { context: { input: 'touch', width: 390, height: 844, version: '0.1.0', level: 3, hero: 'mage' } })
    expect(res.statusCode).toBe(201)
    expect(typeof json(res).id).toBe('string')
    const { items } = await list()
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      username: ALICE, category: 'bug', message: 'Le bouton Descendre ne répond pas.', status: 'new', handledAt: null,
      createdAt: new Date(clock).toISOString(),
      context: { input: 'touch', width: 390, height: 844, version: '0.1.0', level: 3, hero: 'mage' },
    })
  })

  test('sans contexte joint, rien n’est gardé', async () => {
    await send(ALICE)
    expect((await list()).items[0].context).toBeNull()
  })

  test('le contexte ne garde que ce qui sert à reproduire un bug, et borne chaque valeur', async () => {
    await send(ALICE, 'Message assez long pour passer.', {
      context: { screen: 'menu', version: 'v'.repeat(500), input: 'stylus', width: 1e9, height: -4, email: 'a@b.fr', password: 'secret', level: 'dix', hero: 'archer' },
    })
    const { context } = (await list()).items[0]
    expect(context).toEqual({ version: 'v'.repeat(30), width: 20000, hero: 'archer' }) // l'écran, lui, n'est plus gardé
  })

  test('cleanContext : tout ce qui n’est pas un objet donne rien', () => {
    for (const raw of [undefined, null, 'texte', 42, [], {}, { inconnu: 1 }]) expect(cleanContext(raw)).toBeNull()
  })

  test('les quatre catégories sont acceptées, une autre est refusée (400)', async () => {
    for (const category of ['bug', 'idea', 'balance', 'other']) {
      expect((await call(ALICE, 'POST', '/api/feedback', { category, message: `Un message pour ${category}.` })).statusCode).toBe(201)
    }
    for (const category of ['spam', undefined, 3, null]) {
      const res = await call(BOB, 'POST', '/api/feedback', { category, message: 'Un message assez long.' })
      expect(res.statusCode, String(category)).toBe(400)
    }
  })

  test('message trop court ou trop long : 400, rien n’est enregistré', async () => {
    const short = await send(ALICE, 'Trop cour')
    expect(short.statusCode).toBe(400)
    expect(json(short).code).toBe('too-short')
    expect((await send(ALICE, '   ' + 'a'.repeat(9) + '   ')).statusCode).toBe(400) // les espaces autour ne comptent pas
    expect((await send(ALICE, 'a'.repeat(10))).statusCode).toBe(201)
    expect((await send(BOB, 'a'.repeat(1000))).statusCode).toBe(201)
    const long = await send(BOB, 'b'.repeat(1001))
    expect(long.statusCode).toBe(400)
    expect(json(long).code).toBe('too-long')
    expect((await call(BOB, 'POST', '/api/feedback', { category: 'bug' })).statusCode).toBe(400)
    expect((await list()).total).toBe(2)
  })

  test('5 retours par jour et par compte : le sixième est refusé (429), le lendemain on peut reprendre', async () => {
    for (let i = 1; i <= 5; i++) expect((await send(ALICE, `Retour numéro ${i}, assez long.`)).statusCode).toBe(201)
    const sixth = await send(ALICE, 'Retour numéro 6, assez long.')
    expect(sixth.statusCode).toBe(429)
    expect(json(sixth).code).toBe('quota')
    expect((await send(BOB, 'Un autre compte a son propre quota.')).statusCode).toBe(201)
    clock += DAY - 1
    expect((await send(ALICE, 'Retour numéro 7, assez long.')).statusCode).toBe(429)
    clock += 2
    expect((await send(ALICE, 'Retour numéro 7, assez long.')).statusCode).toBe(201)
  })

  test('pas deux messages identiques d’affilée, mais le même message plus tard est permis', async () => {
    expect((await send(ALICE, 'Toujours le même problème.')).statusCode).toBe(201)
    const again = await send(ALICE, 'Toujours le même problème.')
    expect(again.statusCode).toBe(409)
    expect(json(again).code).toBe('duplicate')
    expect((await send(ALICE, 'Un autre message, cette fois.')).statusCode).toBe(201)
    expect((await send(ALICE, 'Toujours le même problème.')).statusCode).toBe(201)
    expect((await send(BOB, 'Toujours le même problème.')).statusCode).toBe(201)
  })

  test('exige un compte (401)', async () => {
    expect((await call(null, 'POST', '/api/feedback', { category: 'bug', message: 'Un message assez long.' })).statusCode).toBe(401)
  })
})

describe('droits', () => {
  test('un joueur simple est refusé (403) sur les trois routes admin, sans compte (401), même quand le retour existe', async () => {
    const id = json(await send(ALICE)).id
    for (const [method, url, payload] of [
      ['GET', '/api/admin/feedback', undefined],
      ['PATCH', `/api/admin/feedback/${id}`, { status: 'validated' }],
      ['DELETE', `/api/admin/feedback/${id}`, undefined],
    ] as const) {
      expect((await call(ALICE, method, url, payload)).statusCode, `${method} ${url}`).toBe(403)
      expect((await call(null, method, url, payload)).statusCode, `${method} ${url} sans compte`).toBe(401)
    }
    expect((await list()).items[0]).toMatchObject({ id, status: 'new' })
  })

  test('sans administrateur déclaré, personne n’a la main', async () => {
    const bare = buildApp()
    const token = await registerAccount(bare, ADMIN)
    expect((await bare.inject({ method: 'GET', url: '/api/admin/feedback', headers: bearer(token) })).statusCode).toBe(403)
    await bare.close()
  })

  test('liste des administrateurs : pseudos séparés par des virgules, casse et espaces ignorés', () => {
    expect(parseAdmins(' OverAngelix , Zoé,, ')).toEqual(['overangelix', 'zoé'])
    expect(parseAdmins(undefined)).toEqual([])
    expect(parseAdmins('')).toEqual([])
    const admins = adminPolicy(['OverAngelix'])
    expect(admins.isAdmin('OVERANGELIX')).toBe(true)
    expect(admins.isAdmin('overangelix2')).toBe(false)
  })

  test('le profil : l’admin voit isAdmin et la pastille, le joueur simple ne voit rien de plus', async () => {
    await send(ALICE)
    await send(BOB, 'Une idée pour les pièges, merci.')
    const admin = json(await call(ADMIN, 'GET', '/api/profile'))
    expect(admin).toMatchObject({ isAdmin: true, pendingFeedback: 2 })
    const player = json(await call(ALICE, 'GET', '/api/profile'))
    expect(player.isAdmin).toBe(false)
    expect('pendingFeedback' in player).toBe(false)
  })
})

describe('lire, valider, supprimer', () => {
  test('liste : les plus récents d’abord, avec le pseudo de l’auteur et le compte des non traités', async () => {
    await send(ALICE, 'Premier retour de la journée.')
    clock += HOUR
    await send(BOB, 'Deuxième retour, une heure après.')
    const body = await list()
    expect(body.items.map((i: { message: string }) => i.message)).toEqual(['Deuxième retour, une heure après.', 'Premier retour de la journée.'])
    expect(body.items.map((i: { username: string }) => i.username)).toEqual([BOB, ALICE])
    expect(body).toMatchObject({ total: 2, pending: 2 })
  })

  test('filtres par statut et par catégorie', async () => {
    const bug = json(await send(ALICE, 'Un bug bien décrit ici.')).id
    await call(BOB, 'POST', '/api/feedback', { category: 'idea', message: 'Une idée bien décrite ici.' })
    await call(ALICE, 'PATCH', `/api/admin/feedback/${bug}`, { status: 'validated' })
    expect((await call(ADMIN, 'PATCH', `/api/admin/feedback/${bug}`, { status: 'validated' })).statusCode).toBe(200)
    expect((await list('?status=new')).items.map((i: { category: string }) => i.category)).toEqual(['idea'])
    expect((await list('?status=validated')).items.map((i: { category: string }) => i.category)).toEqual(['bug'])
    expect((await list('?category=idea')).total).toBe(1)
    expect((await list('?category=balance')).total).toBe(0)
    expect((await list('?status=new&category=bug')).total).toBe(0)
    expect((await list()).total).toBe(2)
    expect((await call(ADMIN, 'GET', '/api/admin/feedback?status=nope')).statusCode).toBe(400)
    expect((await call(ADMIN, 'GET', '/api/admin/feedback?category=nope')).statusCode).toBe(400)
  })

  test('pagination : `limit` et `offset`, le total ne change pas', async () => {
    for (let i = 1; i <= 5; i++) {
      await send(ALICE, `Retour numéro ${i}, assez long.`)
      clock += 1000
    }
    const first = await list('?limit=2')
    expect(first.items.map((i: { message: string }) => i.message)).toEqual(['Retour numéro 5, assez long.', 'Retour numéro 4, assez long.'])
    expect(first.total).toBe(5)
    const next = await list('?limit=2&offset=2')
    expect(next.items.map((i: { message: string }) => i.message)).toEqual(['Retour numéro 3, assez long.', 'Retour numéro 2, assez long.'])
    expect((await list('?limit=0')).items).toHaveLength(1)
    expect((await list('?limit=5000')).items).toHaveLength(5)
  })

  test('valider : le statut change, la date de traitement est posée, la pastille baisse', async () => {
    const id = json(await send(ALICE)).id
    clock += HOUR
    const res = await call(ADMIN, 'PATCH', `/api/admin/feedback/${id}`, { status: 'validated' })
    expect(res.statusCode).toBe(200)
    expect(json(res)).toMatchObject({ id, status: 'validated', handledAt: new Date(clock).toISOString() })
    expect(json(await call(ADMIN, 'GET', '/api/profile')).pendingFeedback).toBe(0)
  })

  test('valider autre chose que « validé » : 400 ; retour inconnu : 404', async () => {
    const id = json(await send(ALICE)).id
    expect((await call(ADMIN, 'PATCH', `/api/admin/feedback/${id}`, { status: 'new' })).statusCode).toBe(400)
    expect((await call(ADMIN, 'PATCH', `/api/admin/feedback/${id}`, {})).statusCode).toBe(400)
    expect((await call(ADMIN, 'PATCH', '/api/admin/feedback/inconnu', { status: 'validated' })).statusCode).toBe(404)
  })

  test('supprimer : définitif (204), puis 404', async () => {
    const id = json(await send(ALICE)).id
    expect((await call(ADMIN, 'DELETE', `/api/admin/feedback/${id}`)).statusCode).toBe(204)
    expect((await list()).total).toBe(0)
    expect((await call(ADMIN, 'DELETE', `/api/admin/feedback/${id}`)).statusCode).toBe(404)
  })

  test('les retours de plus d’un an sont effacés au fil des appels, validés ou non', async () => {
    const old = json(await send(ALICE, 'Un très vieux retour, validé.')).id
    await call(ADMIN, 'PATCH', `/api/admin/feedback/${old}`, { status: 'validated' })
    await send(BOB, 'Un vieux retour jamais traité.')
    await send(BOB, 'Un retour de presque un an.')
    await send(BOB, 'Un retour récent, de la veille.')
    const age = (message: string, days: number) =>
      db.prepare('UPDATE feedback SET created_at = ? WHERE message = ?').run(new Date(clock - days * DAY).toISOString(), message)
    age('Un très vieux retour, validé.', 366)
    age('Un vieux retour jamais traité.', 400)
    age('Un retour de presque un an.', 364)
    age('Un retour récent, de la veille.', 1)
    const body = await list()
    expect(body.items.map((i: { message: string }) => i.message)).toEqual(['Un retour récent, de la veille.', 'Un retour de presque un an.'])
    expect(body).toMatchObject({ total: 2, pending: 2 })
  })

  test('un message est rendu tel quel : le serveur ne transforme jamais le texte du joueur', async () => {
    await send(ALICE, '<img src=x onerror=alert(1)> & "guillemets"')
    expect((await list()).items[0].message).toBe('<img src=x onerror=alert(1)> & "guillemets"')
  })
})

describe('migration', () => {
  test('la table existe avec ses index', () => {
    const indexes = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'feedback'").all() as { name: string }[]).map((i) => i.name)
    expect(indexes).toEqual(expect.arrayContaining(['feedback_status_created', 'feedback_account_created']))
  })
})
