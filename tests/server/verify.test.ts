import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { RAID_MAX_TICKS, createRng, demoRoom, nextU32, runRaid } from '@castle-raid/sim'
import type { RaidInput } from '@castle-raid/sim'
import { buildApp } from '../../server/src/app.ts'
import { scriptedTrapRoute, scriptedWin } from '../sim/scripts.ts'
import { playLikeClient, randomPlayer } from './client-play.ts'

const room = demoRoom()
const app = buildApp()

beforeAll(() => app.ready())
afterAll(() => app.close())

async function verify(payload: unknown) {
  const res = await app.inject({ method: 'POST', url: '/api/raids/verify', payload: payload as object })
  return { status: res.statusCode, body: res.json() }
}

function scriptedPlayer(script: ReturnType<typeof scriptedWin>) {
  let current: RaidInput = { mx: 0, my: 0, attack: false }
  return (tick: number) => {
    const change = script.inputs.find((c) => c.tick === tick)
    if (change) current = change
    return current
  }
}

describe('POST /api/raids/verify : replays croisés client / serveur', () => {
  test('raid par la barricade : le serveur trouve le même résultat que le client', async () => {
    const script = scriptedWin(1)
    const played = playLikeClient(room, script.seed, scriptedPlayer(script))
    const { status, body } = await verify(played)
    expect(status).toBe(200)
    expect(body.result).toEqual(played.claimed)
    expect(body.result).toMatchObject({ status: 'won', ticks: 120, hp: 120 })
    expect(body.match).toBe(true)
  })

  test.each([0, 1, 2, 3])('raid par le piège, graine %i', async (seed) => {
    const script = scriptedTrapRoute(seed)
    const played = playLikeClient(room, seed, scriptedPlayer(script))
    const { body } = await verify(played)
    expect(body.result).toEqual(played.claimed)
    expect(body.match).toBe(true)
  })

  test('200 raids aléatoires donnent le même résultat des deux côtés', async () => {
    const seeds = createRng(2024)
    const statuses = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const seed = nextU32(seeds)
      const played = playLikeClient(room, seed, randomPlayer(seed))
      const { status, body } = await verify(played)
      expect(status, `raid ${i}`).toBe(200)
      expect(body.result, `raid ${i}`).toEqual(played.claimed)
      expect(body.match, `raid ${i}`).toBe(true)
      statuses.add(body.result.status)
    }
    expect(statuses.size).toBeGreaterThan(1)
  })

  test('sans résultat annoncé, match vaut null', async () => {
    const { body } = await verify({ replay: scriptedWin(1) })
    expect(body.match).toBeNull()
    expect(body.result).toEqual(runRaid(room, scriptedWin(1)))
  })
})

describe('POST /api/raids/verify : triche', () => {
  const script = scriptedWin(1)
  const played = playLikeClient(room, script.seed, scriptedPlayer(script))

  test.each([
    ['des points de vie', { hp: 50 }],
    ['la durée', { ticks: 30 }],
    ['l’empreinte', { hash: played.claimed.hash + 1 }],
    ['l’issue', { status: 'dead' }],
  ])('un résultat annoncé avec %s modifiés est refusé', async (_name, patch) => {
    const { status, body } = await verify({ replay: played.replay, claimed: { ...played.claimed, ...patch } })
    expect(status).toBe(200)
    expect(body.match).toBe(false)
    expect(body.result).toEqual(played.claimed)
  })

  test('un replay modifié donne un autre résultat que celui annoncé', async () => {
    const inputs = played.replay.inputs.map((c) => ({ ...c }))
    inputs[1]!.tick += 10
    const { body } = await verify({ replay: { ...played.replay, inputs }, claimed: played.claimed })
    expect(body.match).toBe(false)
  })

  test('une autre graine change le résultat : on ne peut pas réutiliser un replay', async () => {
    const { body } = await verify({ replay: { ...played.replay, seed: 12345 }, claimed: played.claimed })
    expect(body.match).toBe(false)
  })
})

describe('POST /api/raids/verify : entrées invalides', () => {
  const ok = { tick: 1, mx: 0, my: 0, attack: false }
  const replay = (patch: object) => ({ replay: { version: 1, seed: 1, inputs: [], ...patch } })

  test.each([
    ['version inconnue', replay({ version: 2 })],
    ['graine invalide', replay({ seed: -1 })],
    ['entrées absentes', { replay: { version: 1, seed: 1 } }],
    ['entrée nulle', replay({ inputs: [null] })],
    ['axe hors bornes', replay({ inputs: [{ ...ok, mx: 500 }] })],
    ['ticks non croissants', replay({ inputs: [ok, ok] })],
    ['trop d’entrées', replay({ inputs: Array.from({ length: RAID_MAX_TICKS + 1 }, () => ok) })],
    ['replay absent', {}],
    ['replay nul', { replay: null }],
    ['corps nul', null],
    ['résultat annoncé incomplet', { ...replay({}), claimed: { status: 'won' } }],
    ['résultat annoncé avec une issue inconnue', { ...replay({}), claimed: { status: 'ok', ticks: 1, hp: 1, hash: 1 } }],
    ['résultat annoncé non objet', { ...replay({}), claimed: 'won' }],
  ])('400 : %s', async (_name, payload) => {
    const res = await app.inject({ method: 'POST', url: '/api/raids/verify', headers: { 'content-type': 'application/json' }, payload: JSON.stringify(payload) })
    expect(res.statusCode).toBe(400)
    expect(res.json().error).toEqual(expect.any(String))
  })

  test('400 : JSON mal formé', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/raids/verify', headers: { 'content-type': 'application/json' }, payload: '{ pas du json' })
    expect(res.statusCode).toBe(400)
  })

  test('400 : corps vide', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/raids/verify', headers: { 'content-type': 'application/json' }, payload: '' })
    expect(res.statusCode).toBe(400)
  })

  test('413 : corps trop gros', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/raids/verify', headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ padding: 'x'.repeat(400 * 1024) }) })
    expect(res.statusCode).toBe(413)
  })

  test('un replay maximal légitime (une entrée par tick) passe sous la limite', async () => {
    const inputs = Array.from({ length: RAID_MAX_TICKS }, (_v, tick) => ({ tick, mx: tick % 2 === 0 ? 127 : -127, my: -127, attack: true }))
    const res = await app.inject({ method: 'POST', url: '/api/raids/verify', headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ replay: { version: 1, seed: 1, inputs } }) })
    expect(res.statusCode).toBe(200)
  })
})
