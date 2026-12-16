import { describe, expect, test } from 'vitest'
import { ApiError } from '../../client/src/api.ts'
import { buyHeroTalent, descendMine, equipHeroSkills, fetchProfile, hireWorker, markTutorialSeen, refundHeroTalent, resetHeroTalents, setHero, upgradeCastle, upgradeWarehouse } from '../../client/src/profile-api.ts'
import { HERO_PROGRESS, WORKSHOP } from './profile-fixture.ts'

const base = { username: 'A', gold: 0, wood: 0, stone: 0, workshop: WORKSHOP, heroes: HERO_PROGRESS, trophies: 100, level: 1, newRaids: 0 }

function fakeFetch(status: number, body: unknown, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
}

describe('fetchProfile', () => {
  test('lit or, trophées et état du château avec le jeton', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const answer = {
      username: 'Alice', hero: 'sword', gold: 200, wood: 12, stone: 9, workshop: WORKSHOP, heroes: HERO_PROGRESS, trophies: 125, level: 2, newRaids: 3, tutorialSeen: false,
      castle: { id: 'AbCdEfGh', treasure: 800, treasureCap: 1000, shieldUntil: '2026-12-08T12:10:00.000Z' },
    }
    expect(await fetchProfile('tok', fakeFetch(200, answer, capture))).toEqual(answer)
    expect(capture.url).toBe('/api/profile')
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer tok' })
  })

  test('sans château, ou sans bouclier posé', async () => {
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'mage', castle: null }))).castle).toBeNull()
    const noShield = { ...base, hero: 'archer', castle: { id: 'x', treasure: 1000, treasureCap: 1000, shieldUntil: null } }
    expect((await fetchProfile('tok', fakeFetch(200, noShield))).castle?.shieldUntil).toBeNull()
  })

  test('réponse incomplète ou erreur du serveur', async () => {
    expect((await fetchProfile('tok', fakeFetch(200, { username: 'A' })).catch((e) => e)).message).toContain('inattendue')
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', castle: { id: 3 } })).catch((e) => e)).message).toContain('inattendue')
    const error = await fetchProfile('tok', fakeFetch(401, { error: 'Connexion requise ou session expirée.' })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
  })
})

describe('héros dans le profil', () => {
  test('lu avec le profil ; un héros inconnu ou absent est refusé', async () => {
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'mage', castle: null }))).hero).toBe('mage')
    for (const hero of [undefined, 'dragon', 3]) {
      expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero, castle: null })).catch((e) => e)).message, String(hero)).toContain('inattendue')
    }
  })
})

describe('setHero', () => {
  test('envoie le choix avec le jeton et renvoie le héros retenu', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    expect(await setHero('tok', 'archer', fakeFetch(200, { hero: 'archer' }, capture))).toBe('archer')
    expect(capture.url).toBe('/api/profile/hero')
    expect(capture.init?.method).toBe('PUT')
    expect(capture.init?.headers).toEqual({ 'content-type': 'application/json', authorization: 'Bearer tok' })
    expect(JSON.parse(String(capture.init?.body))).toEqual({ hero: 'archer' })
  })

  test('refus du serveur et réponse inattendue', async () => {
    const refused = await setHero('tok', 'mage', fakeFetch(400, { error: 'Héros inconnu.' })).catch((e) => e)
    expect(refused.message).toBe('Héros inconnu.')
    expect(refused.status).toBe(400)
    expect((await setHero('tok', 'mage', fakeFetch(200, { hero: 'dragon' })).catch((e) => e)).message).toContain('inattendue')
  })
})

describe('niveau et matériaux dans le profil', () => {
  test('lus avec le profil ; un niveau absent, hors table ou non entier est refusé', async () => {
    const ok = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', level: 10, wood: 7, stone: 3, castle: null }))
    expect([ok.level, ok.wood, ok.stone]).toEqual([10, 7, 3])
    for (const level of [undefined, 0, 11, 2.5, '3']) {
      expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', level, castle: null })).catch((e) => e)).message, String(level)).toContain('inattendue')
    }
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', wood: undefined, castle: null })).catch((e) => e)).message).toContain('inattendue')
    const noCap = { ...base, hero: 'sword', castle: { id: 'x', treasure: 5, shieldUntil: null } }
    expect((await fetchProfile('tok', fakeFetch(200, noCap)).catch((e) => e)).message).toContain('inattendue')
  })
})

describe('upgradeCastle', () => {
  test('envoie la demande avec le jeton et renvoie le profil à jour', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const answer = { ...base, hero: 'sword', level: 2, gold: 100, wood: 5, stone: 5, castle: null }
    const profile = await upgradeCastle('tok', fakeFetch(200, answer, capture))
    expect(profile).toMatchObject({ level: 2, gold: 100, wood: 5, stone: 5 })
    expect(capture.url).toBe('/api/castle/upgrade')
    expect(capture.init?.method).toBe('POST')
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer tok' })
  })

  test('un refus (409) garde le message du serveur et son statut', async () => {
    const refused = await upgradeCastle('tok', fakeFetch(409, { error: 'Pas assez d’or : il en faut 500.', code: 'not-enough-gold', needed: 500 })).catch((e) => e)
    expect(refused).toBeInstanceOf(ApiError)
    expect(refused.message).toBe('Pas assez d’or : il en faut 500.')
    expect(refused.status).toBe(409)
  })

  test('serveur injoignable, réponse inattendue', async () => {
    const failing = (async () => { throw new TypeError('offline') }) as unknown as typeof fetch
    expect((await upgradeCastle('tok', failing).catch((e) => e)).message).toBe('Serveur injoignable')
    expect((await upgradeCastle('tok', fakeFetch(200, { ok: true })).catch((e) => e)).message).toContain('inattendue')
  })
})

describe('tutoriel', () => {
  test('le profil dit s’il a été vu ; un serveur qui n’en parle pas ne l’impose pas', async () => {
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', castle: null }))).tutorialSeen).toBe(true)
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', castle: null, tutorialSeen: false }))).tutorialSeen).toBe(false)
  })

  test('le marquer comme vu', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    await markTutorialSeen('tok', fakeFetch(200, { tutorialSeen: true }, capture))
    expect(capture.url).toBe('/api/profile/tutorial')
    expect(capture.init).toMatchObject({ method: 'PUT', headers: { authorization: 'Bearer tok' } })
  })
})

describe('Atelier dans le profil', () => {
  test('l’Atelier est lu tel que le serveur l’envoie', async () => {
    const profile = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', castle: null }))
    expect(profile.workshop).toEqual(WORKSHOP)
  })

  test('un Atelier absent ou mal formé est une réponse inattendue', async () => {
    const broken = [
      undefined,
      { ...WORKSHOP, miners: 'un' },
      { ...WORKSHOP, minerPrice: undefined },
      { ...WORKSHOP, warehouse: undefined },
      { ...WORKSHOP, warehouse: { ...WORKSHOP.warehouse, cap: 'beaucoup' } },
      { ...WORKSHOP, mine: { ...WORKSHOP.mine, status: 'sleeping' } },
      { ...WORKSHOP, nowMs: undefined },
      { ...WORKSHOP, mine: { ...WORKSHOP.mine, atMs: 'hier' } },
    ]
    for (const workshop of broken) {
      const error = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', workshop, castle: null })).catch((e) => e)
      expect(error.message).toContain('inattendue')
    }
  })

  test('les prix absents (maximum atteint) sont permis', async () => {
    const workshop = { ...WORKSHOP, minerPrice: null, lumberjackPrice: null, warehouse: { level: 10, cap: 13000, nextCap: null, price: null }, mine: { ...WORKSHOP.mine, descentCost: null } }
    const profile = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', workshop, castle: null }))
    expect(profile.workshop.minerPrice).toBeNull()
    expect(profile.workshop.warehouse.price).toBeNull()
  })
})

describe('actions de l’Atelier', () => {
  const answer = { ...base, hero: 'sword', gold: 80, castle: null }

  test('embaucher envoie le type de travailleur avec le jeton', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const profile = await hireWorker('tok', 'lumberjack', fakeFetch(200, answer, capture))
    expect(profile.gold).toBe(80)
    expect(capture.url).toBe('/api/workshop/hire')
    expect(capture.init?.method).toBe('POST')
    expect(capture.init?.headers).toEqual({ 'content-type': 'application/json', authorization: 'Bearer tok' })
    expect(JSON.parse(capture.init?.body as string)).toEqual({ kind: 'lumberjack' })
  })

  test.each([
    ['descendre', descendMine, '/api/workshop/descend'],
    ['agrandir l’entrepôt', upgradeWarehouse, '/api/workshop/warehouse'],
  ])('%s : demande sans corps, profil à jour en réponse', async (_, action, url) => {
    const capture: { url?: string; init?: RequestInit } = {}
    expect((await action('tok', fakeFetch(200, answer, capture))).gold).toBe(80)
    expect(capture.url).toBe(url)
    expect(capture.init?.method).toBe('POST')
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer tok' })
    expect(capture.init?.body).toBeUndefined()
  })

  test('un refus (409) garde le message du serveur', async () => {
    const refused = await hireWorker('tok', 'miner', fakeFetch(409, { error: 'Pas assez d’or : il en faut 120.', code: 'not-enough-gold', needed: 120 })).catch((e) => e)
    expect(refused).toBeInstanceOf(ApiError)
    expect(refused.message).toBe('Pas assez d’or : il en faut 120.')
    expect(refused.status).toBe(409)
  })
})

describe('rôle admin dans le profil', () => {
  test('un joueur simple n’a ni isAdmin ni pastille', async () => {
    const profile = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', isAdmin: false, castle: null }))
    expect('isAdmin' in profile).toBe(false)
    expect('pendingFeedback' in profile).toBe(false)
  })

  test('l’admin a isAdmin et le nombre de retours à traiter (0 si le serveur ne le dit pas)', async () => {
    const admin = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', isAdmin: true, pendingFeedback: 4, castle: null }))
    expect([admin.isAdmin, admin.pendingFeedback]).toEqual([true, 4])
    const bare = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', isAdmin: true, castle: null }))
    expect(bare.pendingFeedback).toBe(0)
  })

  test('avec un château aussi', async () => {
    const castle = { id: 'x', treasure: 5, treasureCap: 10, shieldUntil: null }
    const admin = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', isAdmin: true, pendingFeedback: 1, castle }))
    expect([admin.isAdmin, admin.castle?.id]).toEqual([true, 'x'])
  })
})

describe('héros dans le profil', () => {
  const progress = { ...HERO_PROGRESS.sword, xp: 80, level: 2, cap: 5, xpInLevel: 28, xpForNext: 64, blocked: false }
  const heroes = { sword: progress, archer: { ...progress, xp: 0, level: 1 }, mage: { ...progress, blocked: true } }

  test('niveau, barre et plafond des trois héros sont lus', async () => {
    const profile = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', heroes, castle: null }))
    expect(profile.heroes).toEqual(heroes)
  })

  test.each([
    ['absents', undefined],
    ['un héros manque', { sword: progress, archer: progress }],
    ['une valeur manque', { ...heroes, mage: { ...progress, level: undefined } }],
    ['un texte à la place d’un nombre', { ...heroes, sword: { ...progress, xp: '80' } }],
    ['« blocked » pas un booléen', { ...heroes, sword: { ...progress, blocked: 1 } }],
    ['le build manque', { ...heroes, sword: { ...progress, build: undefined } }],
    ['le build est inconnu du héros', { ...heroes, sword: { ...progress, build: { slots: [0, 0, 0], talents: ['inconnu'] } } }],
    ['les points manquent', { ...heroes, mage: { ...progress, points: undefined } }],
    ['un prix de remise à zéro en texte', { ...heroes, mage: { ...progress, respecCost: '100' } }],
  ])('héros %s : réponse inattendue', async (_name, bad) => {
    const error = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', heroes: bad, castle: null })).catch((e) => e)
    expect(error.message).toContain('inattendue')
  })
})

describe('arbre de talents : achats, compétences équipées, remise à zéro', () => {
  const answer = { ...base, hero: 'archer', castle: null }

  test('acheter : POST avec le talent dans le corps, le jeton, et le profil rendu', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const profile = await buyHeroTalent('tok', 'archer', 'hp1', fakeFetch(200, answer, capture))
    expect(capture.url).toBe('/api/heroes/archer/talents')
    expect(capture.init?.method).toBe('POST')
    expect(JSON.parse(String(capture.init?.body))).toEqual({ id: 'hp1' })
    expect(capture.init?.headers).toEqual({ 'content-type': 'application/json', authorization: 'Bearer tok' })
    expect(profile.heroes.sword).toEqual(HERO_PROGRESS.sword)
  })

  test('équiper : PUT avec les trois emplacements', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    await equipHeroSkills('tok', 'mage', [0, 1, 0], fakeFetch(200, answer, capture))
    expect(capture.url).toBe('/api/heroes/mage/slots')
    expect(capture.init?.method).toBe('PUT')
    expect(JSON.parse(String(capture.init?.body))).toEqual({ slots: [0, 1, 0] })
  })

  test('rembourser : POST avec le talent dans le corps', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    await refundHeroTalent('tok', 'archer', 'roll.cd', fakeFetch(200, answer, capture))
    expect(capture.url).toBe('/api/heroes/archer/refund')
    expect(capture.init?.method).toBe('POST')
    expect(JSON.parse(String(capture.init?.body))).toEqual({ id: 'roll.cd' })
  })

  test('remettre à zéro : POST sans corps', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    await resetHeroTalents('tok', 'sword', fakeFetch(200, answer, capture))
    expect(capture.url).toBe('/api/heroes/sword/reset')
    expect(capture.init?.method).toBe('POST')
    expect(capture.init?.body).toBeUndefined()
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer tok' })
  })

  test('un refus du serveur remonte avec son message et son code', async () => {
    const refused = fakeFetch(409, { error: 'Pas assez de points' })
    const error = await buyHeroTalent('tok', 'archer', 'hp1', refused).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect([error.status, error.message]).toEqual([409, 'Pas assez de points'])
  })
})
