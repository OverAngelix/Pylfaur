import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { createRng, nextU32, validateCastle } from '@castle-raid/sim'
import type { CastlePlan } from '@castle-raid/sim'
import { ApiError, verifyCastleRaid } from '../../client/src/api.ts'
import { fetchCastle, fetchMyCastle, listOtherCastles, publishCastle } from '../../client/src/castles-api.ts'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import { RaidSession } from '../../client/src/game/session.ts'
import { buildApp } from '../../server/src/app.ts'
import { PASSWORD } from './castle-helpers.ts'
import { registerAccount } from '../../client/src/auth-api.ts'
import { randomPlayer } from './client-play.ts'

type App = ReturnType<typeof buildApp>
let app: App
let tick = 0
// Jetons des deux joueurs, obtenus par le vrai code d'inscription du client.
let ALICE = ''
let BOB = ''
beforeEach(async () => {
  tick = 0
  app = buildApp({ now: () => new Date(Date.UTC(2026, 11, 8, 12, 0, tick++)) })
  ALICE = (await registerAccount('alice', PASSWORD, fetchOverApp())).token
  BOB = (await registerAccount('bobby', PASSWORD, fetchOverApp())).token
})
afterEach(() => app.close())

// Le vrai code du client, branché sur le vrai serveur (sans réseau) : fetch → app.inject.
function fetchOverApp(): typeof fetch {
  return (async (input: string, init?: RequestInit) => {
    const res = await app.inject({
      method: (init?.method ?? 'GET') as 'GET' | 'POST',
      url: String(input),
      headers: init?.headers as Record<string, string> | undefined,
      payload: init?.body as string | undefined,
    })
    return new Response(res.body, { status: res.statusCode })
  }) as typeof fetch
}

// Un château dessiné avec l'éditeur du client : pièges et barricades hors de la diagonale du départ au trésor.
function drawCastle(): CastleEditor {
  const editor = new CastleEditor()
  editor.setTool('trap')
  for (const x of [10, 11, 12]) editor.paintOnce(x, 2)
  editor.setTool('barricade')
  for (const x of [3, 4]) editor.paintOnce(x, 6)
  return editor
}

// Le propriétaire teste son château : course en diagonale, rejouée tick par tick comme dans le navigateur.
function winTheCastle(plan: CastlePlan): RaidSession {
  const validation = validateCastle(plan)
  if (!validation.ok) throw new Error('château invalide')
  const session = new RaidSession(validation.room, 1)
  while (!session.finished) session.tick({ mx: 127, my: 127, attack: false })
  return session
}

describe('publier puis piller, deux identités', () => {
  test('Alice dessine, teste et publie ; Bob le voit, le lit et le pille ; le serveur confirme', async () => {
    const fetchImpl = fetchOverApp()
    const editor = drawCastle()
    expect(editor.validation.ok).toBe(true)
    const plan = editor.plan
    const test = winTheCastle(plan)
    expect(test.state.status).toBe('won')

    const published = await publishCastle(ALICE, plan, test.replay(), fetchImpl)
    expect(published).toMatchObject({ cost: 40, created: true })

    expect(await listOtherCastles(ALICE, fetchImpl)).toEqual([])
    const forBob = await listOtherCastles(BOB, fetchImpl)
    expect(forBob).toHaveLength(1)
    expect(forBob[0]).toMatchObject({ id: published.id, cost: 40 })

    const castle = await fetchCastle(published.id, BOB, fetchImpl)
    expect(castle).toMatchObject({ id: published.id, plan, cost: 40, mine: false })
    expect((await fetchCastle(published.id, ALICE, fetchImpl))?.mine).toBe(true)

    const validation = validateCastle(castle?.plan)
    if (!validation.ok) throw new Error('le château lu par Bob est invalide')
    const outcomes = new Set<string>()
    const seeds = createRng(31)
    for (let i = 0; i < 25; i++) {
      const seed = nextU32(seeds)
      const session = new RaidSession(validation.room, seed)
      const player = randomPlayer(seed)
      while (!session.finished) session.tick(player(session.state.tick))
      const claimed = session.claimedResult()
      if (!claimed) throw new Error('raid non terminé')
      const answer = await verifyCastleRaid(published.id, session.replay(), claimed, fetchImpl)
      expect(answer.match, `raid ${i}`).toBe(true)
      outcomes.add(claimed.status)
    }
    expect(outcomes.size).toBeGreaterThan(1)
  })

  test('Alice retrouve son château publié dans l’éditeur', async () => {
    const fetchImpl = fetchOverApp()
    const plan = drawCastle().plan
    await publishCastle(ALICE, plan, winTheCastle(plan).replay(), fetchImpl)
    const mine = await fetchMyCastle(ALICE, fetchImpl)
    expect(mine?.plan).toEqual(plan)
    const reopened = new CastleEditor()
    reopened.load(mine!.plan)
    expect(reopened.plan).toEqual(plan)
    expect(reopened.cost).toBe(40)
  })

  test('publier à nouveau remplace le château et garde son identifiant', async () => {
    const fetchImpl = fetchOverApp()
    const first = drawCastle().plan
    const created = await publishCastle(ALICE, first, winTheCastle(first).replay(), fetchImpl)
    tick += 20 * 60
    const edited = new CastleEditor(first)
    edited.setTool('erase')
    edited.paintOnce(10, 2)
    const second = await publishCastle(ALICE, edited.plan, winTheCastle(edited.plan).replay(), fetchImpl)
    expect(second).toMatchObject({ id: created.id, cost: 30, created: false })
    expect((await fetchCastle(created.id, BOB, fetchImpl))?.plan).toEqual(edited.plan)
  })

  test('on ne peut pas publier un château qu’on n’a pas gagné, ni avec la preuve d’un autre plan', async () => {
    const fetchImpl = fetchOverApp()
    const easy = new CastleEditor().plan
    const proofOfEasy = winTheCastle(easy).replay()
    const walled = new CastleEditor()
    walled.setTool('wall')
    walled.beginStroke()
    for (const y of [2, 3, 4, 5, 6, 7]) walled.paintTo(7, y)
    walled.endStroke()
    expect(walled.validation.ok).toBe(true)

    const error = await publishCastle(ALICE, walled.plan, proofOfEasy, fetchImpl).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toContain('gagner avant de le publier')
    expect(await listOtherCastles(BOB, fetchImpl)).toEqual([])
  })

  test('un plan invalide est refusé avec son motif', async () => {
    const fetchImpl = fetchOverApp()
    const editor = new CastleEditor()
    editor.setTool('wall')
    editor.beginStroke()
    for (let y = 1; y <= 7; y++) editor.paintTo(7, y)
    editor.endStroke()
    const error = await publishCastle(ALICE, editor.plan, winTheCastle(new CastleEditor().plan).replay(), fetchImpl).catch((e) => e)
    expect(error.message).toBe('Aucun chemin ne mène du départ au trésor.')
  })

  test('piller un château qui n’existe pas : introuvable', async () => {
    const fetchImpl = fetchOverApp()
    expect(await fetchCastle('inconnu', BOB, fetchImpl)).toBeNull()
    const error = await verifyCastleRaid('inconnu', { version: 1, seed: 1, inputs: [] }, { status: 'timeout', ticks: 1800, hp: 100, hash: 1 }, fetchImpl).catch((e) => e)
    expect(error.message).toBe('Château introuvable.')
  })

  test('un résultat falsifié sur le château d’un autre est détecté', async () => {
    const fetchImpl = fetchOverApp()
    const plan = drawCastle().plan
    const { id } = await publishCastle(ALICE, plan, winTheCastle(plan).replay(), fetchImpl)
    const validation = validateCastle(plan)
    if (!validation.ok) throw new Error('invalide')
    const session = new RaidSession(validation.room, 5)
    while (!session.finished) session.tick({ mx: 0, my: 0, attack: false })
    const honest = session.claimedResult()!
    expect((await verifyCastleRaid(id, session.replay(), honest, fetchImpl)).match).toBe(true)
    const cheat = { ...honest, status: 'won' as const }
    expect((await verifyCastleRaid(id, session.replay(), cheat, fetchImpl)).match).toBe(false)
  })
})
