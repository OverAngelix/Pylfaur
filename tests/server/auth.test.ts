import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { LOCK_MINUTES, MAX_LOGIN_FAILURES, SESSION_DAYS } from '../../server/src/limits.ts'
import { PASSWORD, bearer } from './castle-helpers.ts'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

type App = ReturnType<typeof buildApp>
let app: App
let clock = Date.UTC(2026, 0, 1)
beforeEach(() => {
  clock = Date.UTC(2026, 0, 1)
  app = buildApp({ db: openDatabase(':memory:'), now: () => new Date(clock) })
})
afterEach(() => app.close())

const json = (res: { json: () => unknown }) => res.json() as Record<string, any>
const register = (username: string, password = PASSWORD) => app.inject({ method: 'POST', url: '/api/auth/register', payload: { username, password } })
const login = (username: string, password = PASSWORD) => app.inject({ method: 'POST', url: '/api/auth/login', payload: { username, password } })
const me = (token: string) => app.inject({ method: 'GET', url: '/api/auth/me', headers: bearer(token) })

describe('inscription', () => {
  test('crée un compte et ouvre une session de 90 jours', async () => {
    const res = await register('alice')
    expect(res.statusCode).toBe(201)
    const body = json(res)
    expect(body.username).toBe('alice')
    expect(body.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(new Date(body.expiresAt).getTime()).toBe(clock + SESSION_DAYS * DAY)
    expect(SESSION_DAYS).toBe(90)
  })

  test('ne renvoie jamais le mot de passe ni son empreinte', async () => {
    const res = await register('alice')
    expect(res.body).not.toContain(PASSWORD)
    expect(res.body).not.toContain('scrypt')
  })

  test('le mot de passe est stocké haché, le jeton aussi', async () => {
    const db = openDatabase(':memory:')
    const local = buildApp({ db })
    const { token } = json(await local.inject({ method: 'POST', url: '/api/auth/register', payload: { username: 'alice', password: PASSWORD } }))
    const stored = JSON.stringify([db.prepare('SELECT * FROM accounts').all(), db.prepare('SELECT * FROM sessions').all()])
    expect(stored).not.toContain(PASSWORD)
    expect(stored).not.toContain(token)
    await local.close()
  })

  test('refuse un pseudo déjà pris, sans tenir compte des majuscules (409)', async () => {
    await register('Alice')
    for (const name of ['Alice', 'alice', 'ALICE']) {
      const res = await register(name)
      expect(res.statusCode, name).toBe(409)
      expect(json(res).error).toBe('Ce pseudo est déjà pris.')
    }
  })

  test.each([['ab'], ['a'.repeat(21)], ['avec espace'], ['é accentué'], ['pseudo!'], ['']])('refuse le pseudo « %s » (400)', async (name) => {
    const res = await register(name)
    expect(res.statusCode).toBe(400)
    expect(json(res).error).toContain('Pseudo')
  })

  test.each([
    ['_alice', 'commence'],
    ['alice-', 'finir'],
    ['al__ice', 'de suite'],
    ['al--ice', 'de suite'],
    ['12345', '2 lettres'],
    ['1a234', '2 lettres'],
    ['Admin', 'réservé'],
    ['xX_Moderateur_Xx', 'réservé'],
    ['Ad_m1n', 'réservé'],
    ['Support42', 'réservé'],
    ['CastleRaid', 'réservé'],
    ['null', 'réservé'],
    ['NULL', 'réservé'],
    ['Null_42', 'réservé'],
    ['n-u-l-l', 'réservé'],
    ['nu11', 'réservé'],
    ['undefined', 'réservé'],
    ['Unknown', 'réservé'],
    ['unknown99', 'réservé'],
    ['nan', 'réservé'],
    ['None', 'réservé'],
    ['Guest', 'réservé'],
    ['root', 'réservé'],
    ['Anonyme', 'réservé'],
    ['fuck_you', 'pas autorisé'],
    ['Sh1tPlayer', 'pas autorisé'],
    ['Connard69', 'pas autorisé'],
  ])('refuse le pseudo « %s » (règles des pseudos)', async (name, motif) => {
    const res = await register(name)
    expect(res.statusCode).toBe(400)
    expect(json(res).error).toContain(motif)
  })

  test.each([['Alice'], ['bob42'], ['Le-Chevalier'], ['Dame_Noire'], ['a1'.repeat(10)], ['Zoe'], ['Banane'], ['Nullard'], ['Rootine'], ['Usernamed'], ['NanaMouskouri']])('accepte le pseudo « %s »', async (name) => {
    expect((await register(name)).statusCode).toBe(201)
  })

  test('refuse un mot de passe trop court ou trop long (400)', async () => {
    expect((await register('alice', '1234567')).statusCode).toBe(400)
    expect((await register('alice', 'x'.repeat(129))).statusCode).toBe(400)
    expect((await register('alice', 'x'.repeat(8))).statusCode).toBe(201)
  })

  test.each([[null], [{}], [{ username: 3, password: 4 }]])('refuse un corps invalide : %j', async (payload) => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: payload as object })
    expect(res.statusCode).toBe(400)
  })
})

describe('corps qui n’est pas du JSON', () => {
  test('refusé (415)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: 'texte' })
    expect(res.statusCode).toBe(415)
  })
})

describe('connexion', () => {
  beforeEach(async () => {
    await register('Alice')
  })

  test('le bon mot de passe ouvre une session, le pseudo se tape sans tenir compte des majuscules', async () => {
    const res = await login('alice')
    expect(res.statusCode).toBe(200)
    expect(json(res).username).toBe('Alice')
    expect((await me(json(res).token)).statusCode).toBe(200)
  })

  test('chaque connexion a son propre jeton, tous valables', async () => {
    const a = json(await login('alice')).token
    const b = json(await login('alice')).token
    expect(a).not.toBe(b)
    expect(json(await me(a)).username).toBe('Alice')
    expect(json(await me(b)).username).toBe('Alice')
  })

  test('mauvais mot de passe et pseudo inconnu donnent la même réponse (401)', async () => {
    const wrong = await login('alice', 'mauvais-mot-de-passe')
    const unknown = await login('personne', 'mauvais-mot-de-passe')
    expect(wrong.statusCode).toBe(401)
    expect(unknown.statusCode).toBe(401)
    expect(json(wrong).error).toBe(json(unknown).error)
  })

  test('annonce les tentatives restantes sur 5', async () => {
    expect(MAX_LOGIN_FAILURES).toBe(5)
    const first = await login('alice', 'faux-faux-faux')
    expect(json(first).remaining).toBe(4)
    expect(json(first).error).toContain('4 tentatives restantes sur 5')
    expect(json(await login('alice', 'faux-faux-faux')).remaining).toBe(3)
  })

  test('la 5e erreur bloque le compte (429), même avec le bon mot de passe', async () => {
    for (let i = 0; i < 4; i++) expect((await login('alice', 'faux-faux-faux')).statusCode).toBe(401)
    const fifth = await login('alice', 'faux-faux-faux')
    expect(fifth.statusCode).toBe(429)
    expect(json(fifth).retryAfterMinutes).toBe(LOCK_MINUTES)
    const blocked = await login('alice')
    expect(blocked.statusCode).toBe(429)
    expect(json(blocked).error).toContain('15 min')
  })

  test('le blocage se lève après 15 minutes, pas avant', async () => {
    for (let i = 0; i < 5; i++) await login('alice', 'faux-faux-faux')
    clock += 14 * MINUTE
    expect((await login('alice')).statusCode).toBe(429)
    clock += 1 * MINUTE + 1
    expect((await login('alice')).statusCode).toBe(200)
  })

  test('après le blocage, le compteur repart de zéro', async () => {
    for (let i = 0; i < 5; i++) await login('alice', 'faux-faux-faux')
    clock += 16 * MINUTE
    expect(json(await login('alice', 'faux-faux-faux')).remaining).toBe(4)
  })

  test('une connexion réussie remet le compteur à zéro', async () => {
    for (let i = 0; i < 4; i++) await login('alice', 'faux-faux-faux')
    expect((await login('alice')).statusCode).toBe(200)
    expect(json(await login('alice', 'faux-faux-faux')).remaining).toBe(4)
  })

  test('les échecs anciens ne comptent plus', async () => {
    for (let i = 0; i < 4; i++) await login('alice', 'faux-faux-faux')
    clock += 16 * MINUTE
    expect(json(await login('alice', 'faux-faux-faux')).remaining).toBe(4)
  })

  test('le blocage touche aussi les pseudos inconnus (rien ne trahit l’existence du compte), mais pas les autres comptes', async () => {
    await register('bobby')
    for (let i = 0; i < 5; i++) await login('personne', 'faux-faux-faux')
    expect((await login('personne')).statusCode).toBe(429)
    expect((await login('bobby')).statusCode).toBe(200)
  })

  test('les majuscules du pseudo ne contournent pas le blocage', async () => {
    for (const name of ['alice', 'ALICE', 'Alice', 'aLiCe', 'alice']) await login(name, 'faux-faux-faux')
    expect((await login('ALICE')).statusCode).toBe(429)
  })

  test.each([[null], [{ username: 'alice' }], [{ username: 'a'.repeat(65), password: 'x' }]])('corps invalide : %j', async (payload) => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: payload as object })
    expect(res.statusCode).toBe(400)
  })
})

describe('jeton', () => {
  let token: string
  beforeEach(async () => {
    token = json(await register('alice')).token
  })

  test('est valable jusqu’à 90 jours, refusé ensuite', async () => {
    clock += 90 * DAY - 1000
    expect((await me(token)).statusCode).toBe(200)
    clock += 1000
    const res = await me(token)
    expect(res.statusCode).toBe(401)
    expect(json(res).error).toContain('expirée')
  })

  test('un jeton expiré est supprimé de la base', async () => {
    const db = openDatabase(':memory:')
    const local = buildApp({ db, now: () => new Date(clock) })
    const { token: t } = json(await local.inject({ method: 'POST', url: '/api/auth/register', payload: { username: 'zoe', password: PASSWORD } }))
    clock += 91 * DAY
    await local.inject({ method: 'GET', url: '/api/auth/me', headers: bearer(t) })
    expect(db.prepare('SELECT COUNT(*) AS n FROM sessions').get()).toEqual({ n: 0 })
    await local.close()
  })

  test.each([
    ['absent', undefined],
    ['inventé', 'Bearer ' + 'a'.repeat(43)],
    ['mal formé', 'Bearer'],
    ['d’un autre type', 'Basic YWxpY2U6c2VjcmV0'],
    ['sans préfixe', 'x'.repeat(43)],
  ])('un jeton %s est refusé (401)', async (_n, authorization) => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/me', headers: authorization ? { authorization } : {} })
    expect(res.statusCode).toBe(401)
  })

  test('la déconnexion invalide le jeton, mais pas les autres sessions du compte', async () => {
    const other = json(await login('alice')).token
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: bearer(token) })
    expect(res.statusCode).toBe(204)
    expect((await me(token)).statusCode).toBe(401)
    expect((await me(other)).statusCode).toBe(200)
  })

  test('se déconnecter sans jeton ne plante pas', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/auth/logout' })).statusCode).toBe(204)
  })
})

describe('comptes et châteaux', () => {
  test('le château d’un compte le suit sur un autre appareil (autre connexion)', async () => {
    const { diagonalProof } = await import('./castle-helpers.ts')
    const { emptyCastle } = await import('@castle-raid/sim')
    const first = json(await register('alice')).token
    const id = json(await app.inject({ method: 'POST', url: '/api/castles', headers: bearer(first), payload: { plan: emptyCastle(), proof: diagonalProof() } })).id
    const second = json(await login('alice')).token
    const mine = await app.inject({ method: 'GET', url: '/api/castles/mine', headers: bearer(second) })
    expect(json(mine).id).toBe(id)
  })
})

describe('bourse et trophées', () => {
  test('un nouveau compte commence à 0 or et 100 trophées', async () => {
    const db = openDatabase(':memory:')
    const local = buildApp({ db })
    const { token } = json(await local.inject({ method: 'POST', url: '/api/auth/register', payload: { username: 'zoe', password: PASSWORD } }))
    expect(token).toBeTruthy()
    const row = db.prepare("SELECT id FROM accounts WHERE username = 'zoe'").get() as { id: string }
    const { AccountStore } = await import('../../server/src/accounts.ts')
    expect(new AccountStore(db).profile(row.id)).toEqual({ gold: 0, trophies: 100, level: 1, materials: 0 })
    expect(new AccountStore(db).profile('inconnu')).toBeNull()
    await local.close()
  })
})
