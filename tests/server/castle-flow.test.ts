import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { playBot, validateCastle } from '@pylfaur/sim'
import type { CastlePlan, RaidInput, Replay } from '@pylfaur/sim'
import { ApiError } from '../../client/src/api.ts'
import { fetchCastle, fetchMyCastle, listOtherCastles, publishCastle } from '../../client/src/castles-api.ts'
import { fetchReceivedRaids, fetchSentRaids } from '../../client/src/journal-api.ts'
import { describeReceived, describeSent } from '../../client/src/journal.ts'
import { finishRaid, startRaid } from '../../client/src/raids-api.ts'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import { RaidSession } from '../../client/src/game/session.ts'
import { buildApp } from '../../server/src/app.ts'
import { PASSWORD } from './castle-helpers.ts'
import { registerAccount } from '../../client/src/auth-api.ts'
import { randomPlayer } from './client-play.ts'

type App = ReturnType<typeof buildApp>
let app: App
const HOUR = 3_600_000
let clock = Date.UTC(2026, 11, 8, 12, 0, 0)
// Jetons des deux joueurs, obtenus par le vrai code d'inscription du client.
let ALICE = ''
let BOB = ''
beforeEach(async () => {
  clock = Date.UTC(2026, 11, 8, 12, 0, 0)
  app = buildApp({ now: () => new Date(clock) })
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

// Un château dessiné avec l'éditeur du client : quatre pointes sur des emplacements (24 points), hors du chemin du robot.
function drawCastle(): CastleEditor {
  const editor = new CastleEditor()
  editor.setTool('spikes')
  for (const [x, y] of [[6, 1], [7, 1], [14, 1], [15, 1]] as const) editor.paintOnce(x, y)
  return editor
}

// Entrées d'un replay, rejouées tick par tick comme le fait le navigateur.
function replayPlayer(replay: Replay): (tick: number) => RaidInput {
  return (tick) => {
    let current: RaidInput = { mx: 0, my: 0, attack: false }
    for (const change of replay.inputs) {
      if (change.tick > tick) break
      current = change
    }
    return current
  }
}

// Le propriétaire teste son château (ici avec le robot) : la partie est rejouée tick par tick comme dans le navigateur.
function winTheCastle(plan: CastlePlan, seed = 1): RaidSession {
  const validation = validateCastle(plan)
  if (!validation.ok) throw new Error('château invalide')
  const player = replayPlayer(playBot(validation.room, seed).replay)
  const session = new RaidSession(validation.room, seed)
  while (!session.finished) session.tick(player(session.state.tick))
  return session
}

// Un raid joué par le robot avec la graine du serveur.
function botRaid(room: ReturnType<typeof validateCastle> & { ok: true }, seed: number): RaidSession {
  const player = replayPlayer(playBot(room.room, seed).replay)
  const session = new RaidSession(room.room, seed)
  while (!session.finished) session.tick(player(session.state.tick))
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
    expect(published).toMatchObject({ cost: 24, created: true })

    expect(await listOtherCastles(ALICE, fetchImpl)).toEqual([])
    const forBob = await listOtherCastles(BOB, fetchImpl)
    expect(forBob).toHaveLength(1)
    expect(forBob[0]).toMatchObject({ id: published.id, cost: 24 })

    const castle = await fetchCastle(published.id, BOB, fetchImpl)
    expect(castle).toMatchObject({ id: published.id, plan, cost: 24, mine: false })
    expect((await fetchCastle(published.id, ALICE, fetchImpl))?.mine).toBe(true)

    // Bob pille 12 fois : à chaque fois le serveur donne la graine, le client joue, le serveur rejoue et règle.
    let wins = 0
    for (let i = 0; i < 12; i++) {
      clock += 25 * HOUR // bouclier levé, quotas remis à zéro
      const raid = await startRaid(BOB, published.id, fetchImpl)
      const room = validateCastle(raid.plan)
      if (!room.ok) throw new Error('le château lu par Bob est invalide')
      const session = new RaidSession(room.room, raid.seed)
      const player = i % 3 === 0 ? replayPlayer(playBot(room.room, raid.seed).replay) : i % 3 === 1 ? () => ({ mx: 0, my: 0, attack: false }) : randomPlayer(raid.seed + i)
      while (!session.finished) session.tick(player(session.state.tick))
      const claimed = session.claimedResult()
      if (!claimed) throw new Error('raid non terminé')
      const answer = await finishRaid(BOB, raid.raidId, session.replay(), claimed, fetchImpl)
      expect(answer.match, `raid ${i}`).toBe(true)
      const loot = answer.settlement?.loot ?? -1
      expect(claimed.status === 'won' ? loot > 0 : loot === 0, `raid ${i} : butin ${loot} pour ${claimed.status}`).toBe(true)
      if (claimed.status === 'won') wins++
    }
    expect(wins).toBeGreaterThanOrEqual(4)
  })

  test('un raid gagné rapporte du butin et des trophées, et protège le château', async () => {
    const fetchImpl = fetchOverApp()
    const plan = drawCastle().plan
    const { id } = await publishCastle(ALICE, plan, winTheCastle(plan).replay(), fetchImpl)

    const raid = await startRaid(BOB, id, fetchImpl)
    const room = validateCastle(raid.plan)
    if (!room.ok) throw new Error('invalide')
    const session = botRaid(room, raid.seed)
    const answer = await finishRaid(BOB, raid.raidId, session.replay(), session.claimedResult()!, fetchImpl)
    const { xp, ...settled } = answer.settlement!
    expect(settled).toEqual({ loot: 200, attackerDelta: 25, attackerTrophies: 125, gold: 200, wood: 3, stone: 3, shielded: true })
    // Victoire : 30, plus 10 si le raid a duré plus de 10 secondes ; l'expérience va à l'épéiste, qui reste au niveau 1.
    expect([xp?.hero, xp?.levelBefore, xp?.level]).toEqual(['sword', 1, 1])
    expect(xp?.gained).toBeGreaterThanOrEqual(30)
    expect(xp?.total).toBe(xp?.gained)

    // Le journal : Alice lit le pillage subi, Bob le raid qu'il a lancé, avec le texte que verra le joueur.
    const subis = await fetchReceivedRaids(ALICE, fetchImpl)
    expect(subis.map((r) => describeReceived(r).text)).toEqual(['bobby a pillé 200 or de ton château · 🏆 −15'])
    const lances = await fetchSentRaids(BOB, fetchImpl)
    expect(lances.map((r) => describeSent(r).text)).toEqual(['Tu as pillé alice : +200 or · 🏆 +25'])

    // Le château est protégé : un second raid est refusé avec le motif du serveur.
    const error = await startRaid(BOB, id, fetchImpl).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(409)
    expect(error.message).toMatch(/^Ce château est protégé encore \d+ min\.$/)
    // Et Alice ne peut pas piller son propre château.
    expect((await startRaid(ALICE, id, fetchImpl).catch((e) => e)).message).toBe('Tu ne peux pas piller ton propre château.')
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
    expect(reopened.cost).toBe(24)
  })

  test('publier à nouveau remplace le château et garde son identifiant', async () => {
    const fetchImpl = fetchOverApp()
    const first = drawCastle().plan
    const created = await publishCastle(ALICE, first, winTheCastle(first).replay(), fetchImpl)
    clock += 20 * 60_000
    const edited = new CastleEditor(first)
    edited.setTool('erase')
    edited.paintOnce(6, 1)
    const second = await publishCastle(ALICE, edited.plan, winTheCastle(edited.plan).replay(), fetchImpl)
    expect(second).toMatchObject({ id: created.id, cost: 18, created: false })
    expect((await fetchCastle(created.id, BOB, fetchImpl))?.plan).toEqual(edited.plan)
  })

  test('on ne peut pas publier un château qu’on n’a pas gagné, ni avec la preuve d’un autre plan', async () => {
    const fetchImpl = fetchOverApp()
    const easy = new CastleEditor().plan
    const proofOfEasy = winTheCastle(easy).replay()
    const walled = new CastleEditor()
    walled.setTool('wall')
    walled.paintOnce(4, 6) // porte fermée : le chemin du robot sur le château vide est coupé, un détour existe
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
    editor.paintOnce(8, 3)
    editor.paintOnce(4, 6)
    const error = await publishCastle(ALICE, editor.plan, winTheCastle(new CastleEditor().plan).replay(), fetchImpl).catch((e) => e)
    expect(error.message).toBe('Aucun chemin ne mène du départ au trésor.')
  })

  test('piller un château qui n’existe pas : introuvable', async () => {
    const fetchImpl = fetchOverApp()
    expect(await fetchCastle('inconnu', BOB, fetchImpl)).toBeNull()
    const error = await startRaid(BOB, 'inconnu', fetchImpl).catch((e) => e)
    expect(error.message).toBe('Château introuvable.')
    expect(error.status).toBe(404)
  })

  test('un résultat falsifié est détecté et ne rapporte rien', async () => {
    const fetchImpl = fetchOverApp()
    const plan = drawCastle().plan
    const { id } = await publishCastle(ALICE, plan, winTheCastle(plan).replay(), fetchImpl)
    const raid = await startRaid(BOB, id, fetchImpl)
    const room = validateCastle(raid.plan)
    if (!room.ok) throw new Error('invalide')
    const session = new RaidSession(room.room, raid.seed)
    while (!session.finished) session.tick({ mx: 0, my: 0, attack: false })
    const honest = session.claimedResult()!
    const cheat = { ...honest, status: 'won' as const }
    const answer = await finishRaid(BOB, raid.raidId, session.replay(), cheat, fetchImpl)
    expect(answer.match).toBe(false)
    expect(answer.result.status).toBe('timeout')
    expect(answer.settlement?.loot).toBe(0)
  })

  test('un replay joué avec une autre graine que celle du serveur est refusé', async () => {
    const fetchImpl = fetchOverApp()
    const plan = drawCastle().plan
    const { id } = await publishCastle(ALICE, plan, winTheCastle(plan).replay(), fetchImpl)
    const raid = await startRaid(BOB, id, fetchImpl)
    const room = validateCastle(raid.plan)
    if (!room.ok) throw new Error('invalide')
    const wrongSeed = (raid.seed + 1) >>> 0
    const player = replayPlayer(playBot(room.room, wrongSeed).replay)
    const session = new RaidSession(room.room, wrongSeed)
    while (!session.finished) session.tick(player(session.state.tick))
    const error = await finishRaid(BOB, raid.raidId, session.replay(), session.claimedResult()!, fetchImpl).catch((e) => e)
    expect(error.status).toBe(400)
    expect(error.message).toContain('graine')
  })
})
