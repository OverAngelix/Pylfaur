import type { DatabaseSync } from 'node:sqlite'
import {
  MAX_WAREHOUSE,
  MINE_MAX_DEPTH,
  START_WORKERS,
  advanceMine,
  advanceWood,
  descend,
  descentCost,
  maxWorkers,
  mineCells,
  mineSeedOf,
  mineStatus,
  stonePerCell,
  stonePerHour,
  warehouseCap,
  warehouseUpgradePrice,
  woodPerHour,
  workerPrice,
} from '@pylfaur/sim'
import type { MineState, MineStatus, WorkerKind } from '@pylfaur/sim'
import { inTransaction } from './db.ts'

interface WorkshopRow {
  miners: number
  lumberjacks: number
  warehouse: number
  depth: number
  dug: number
  stone: number
  mine_at: string
  wood: number
  wood_at: string
}

// Ce que l'Atelier d'un compte contient à un instant : stocks, travailleurs, entrepôt et grille de la mine en cours.
export interface WorkshopView {
  // Heure du serveur à cette lecture, et instants jusqu'auxquels la production est comptée : le client en part pour animer sans se tromper.
  nowMs: number
  woodAtMs: number
  wood: number
  stone: number
  miners: number
  maxMiners: number
  // Prix du prochain mineur ; null si le maximum est atteint.
  minerPrice: number | null
  lumberjacks: number
  maxLumberjacks: number
  lumberjackPrice: number | null
  warehouse: { level: number; cap: number; nextCap: number | null; price: number | null }
  // `seed` : graine de la forme de la grille de ce compte (décor seulement, voir `mineLayout`).
  mine: { depth: number; cells: number; dug: number; stonePerCell: number; status: MineStatus; descentCost: number | null; atMs: number; seed: number }
  woodPerHour: number
  stonePerHour: number
}

export type WorkshopRefusal = 'not-enough-gold' | 'max-workers' | 'mine-not-finished' | 'max-depth' | 'max-warehouse'

export type WorkshopOutcome = { ok: true } | { ok: false; reason: WorkshopRefusal; needed?: number }

const COLUMNS = 'miners, lumberjacks, warehouse, depth, dug, stone, mine_at, wood, wood_at'

// L'Atelier de chaque compte : les mineurs, les bûcherons et l'entrepôt produisent seuls, tout est calculé à la lecture depuis le dernier
// instant compté (rien n'est écrit pour une simple lecture). Toute dépense règle d'abord la production au tarif d'avant.
// L'horloge est injectée pour que les tests n'attendent jamais en vrai.
export class WorkshopStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // La ligne de l'Atelier se crée à la première lecture : un compte neuf commence avec un mineur et un bûcheron, la production part de là.
  private row(accountId: string): WorkshopRow {
    const at = this.now().toISOString()
    this.db
      .prepare('INSERT OR IGNORE INTO workshops (account_id, miners, lumberjacks, mine_at, wood_at) VALUES (?, ?, ?, ?, ?)')
      .run(accountId, START_WORKERS, START_WORKERS, at, at)
    return this.db.prepare(`SELECT ${COLUMNS} FROM workshops WHERE account_id = ?`).get(accountId) as unknown as WorkshopRow
  }

  // À la création du compte : la production part de là, pas de la première visite.
  ensure(accountId: string): void {
    this.row(accountId)
  }

  private since(iso: string, nowMs: number): number {
    const ms = Date.parse(iso)
    return Number.isNaN(ms) ? nowMs : ms
  }

  private settled(row: WorkshopRow, nowMs: number): { mine: MineState; wood: { amount: number; atMs: number } } {
    const cap = warehouseCap(row.warehouse)
    const mine = advanceMine(
      { depth: row.depth, dug: row.dug, stone: row.stone, atMs: this.since(row.mine_at, nowMs) },
      row.miners,
      cap,
      nowMs,
    )
    const wood = advanceWood({ amount: row.wood, atMs: this.since(row.wood_at, nowMs) }, row.lumberjacks, cap, nowMs)
    return { mine, wood }
  }

  private save(accountId: string, mine: MineState, wood: { amount: number; atMs: number }, extra: { miners?: number; lumberjacks?: number; warehouse?: number } = {}): void {
    const current = this.db.prepare('SELECT miners, lumberjacks, warehouse FROM workshops WHERE account_id = ?').get(accountId) as {
      miners: number
      lumberjacks: number
      warehouse: number
    }
    this.db
      .prepare(
        `UPDATE workshops SET miners = ?, lumberjacks = ?, warehouse = ?, depth = ?, dug = ?, stone = ?, mine_at = ?, wood = ?, wood_at = ?
         WHERE account_id = ?`,
      )
      .run(
        extra.miners ?? current.miners,
        extra.lumberjacks ?? current.lumberjacks,
        extra.warehouse ?? current.warehouse,
        mine.depth,
        mine.dug,
        mine.stone,
        new Date(mine.atMs).toISOString(),
        wood.amount,
        new Date(wood.atMs).toISOString(),
        accountId,
      )
  }

  // Lecture seule : l'état de l'Atelier à l'instant présent.
  view(accountId: string, castleLevel: number): WorkshopView {
    const nowMs = this.now().getTime()
    const row = this.row(accountId)
    const { mine, wood } = this.settled(row, nowMs)
    const cap = warehouseCap(row.warehouse)
    const nextWarehouse = row.warehouse < MAX_WAREHOUSE ? warehouseCap(row.warehouse + 1) : null
    return {
      nowMs,
      woodAtMs: wood.atMs,
      wood: wood.amount,
      stone: mine.stone,
      miners: row.miners,
      maxMiners: maxWorkers('miner', castleLevel),
      minerPrice: row.miners < maxWorkers('miner', castleLevel) ? workerPrice('miner', row.miners) : null,
      lumberjacks: row.lumberjacks,
      maxLumberjacks: maxWorkers('lumberjack', castleLevel),
      lumberjackPrice: row.lumberjacks < maxWorkers('lumberjack', castleLevel) ? workerPrice('lumberjack', row.lumberjacks) : null,
      warehouse: { level: row.warehouse, cap, nextCap: nextWarehouse, price: warehouseUpgradePrice(row.warehouse) },
      mine: {
        depth: mine.depth,
        cells: mineCells(mine.depth),
        dug: mine.dug,
        stonePerCell: stonePerCell(mine.depth),
        status: mineStatus(mine, cap),
        descentCost: descentCost(mine.depth),
        atMs: mine.atMs,
        seed: mineSeedOf(accountId),
      },
      woodPerHour: woodPerHour(row.lumberjacks),
      stonePerHour: stonePerHour(row.miners, mine.depth),
    }
  }

  // Bois et pierre en stock maintenant (sans rien écrire).
  stock(accountId: string): { wood: number; stone: number } {
    const row = this.row(accountId)
    const { mine, wood } = this.settled(row, this.now().getTime())
    return { wood: wood.amount, stone: mine.stone }
  }

  // Règle la production jusqu'à maintenant et ajoute ou retire des matériaux. Le butin d'un raid peut dépasser l'entrepôt ; une dépense
  // plus grande que le stock est une erreur de l'appelant, qui doit l'avoir vérifié dans la même transaction.
  adjust(accountId: string, wood: number, stone: number): { wood: number; stone: number } {
    return inTransaction(this.db, () => {
      const nowMs = this.now().getTime()
      const settled = this.settled(this.row(accountId), nowMs)
      if (settled.wood.amount + wood < 0 || settled.mine.stone + stone < 0) throw new RangeError('stock insuffisant')
      const mine = { ...settled.mine, stone: settled.mine.stone + stone }
      const next = { ...settled.wood, amount: settled.wood.amount + wood }
      this.save(accountId, mine, next)
      return { wood: next.amount, stone: mine.stone }
    })
  }

  private gold(accountId: string): number {
    const row = this.db.prepare('SELECT gold FROM accounts WHERE id = ?').get(accountId) as { gold: number } | undefined
    if (!row) throw new Error(`compte ${accountId} introuvable`)
    return row.gold
  }

  private pay(accountId: string, gold: number): void {
    this.db.prepare('UPDATE accounts SET gold = gold - ? WHERE id = ?').run(gold, accountId)
  }

  // Embauche un mineur ou un bûcheron : l'or est débité, la production d'avant est réglée au tarif d'avant.
  hire(accountId: string, kind: WorkerKind, castleLevel: number): WorkshopOutcome {
    return inTransaction(this.db, () => {
      const nowMs = this.now().getTime()
      const row = this.row(accountId)
      const owned = kind === 'miner' ? row.miners : row.lumberjacks
      if (owned >= maxWorkers(kind, castleLevel)) return { ok: false, reason: 'max-workers' }
      const price = workerPrice(kind, owned)
      if (this.gold(accountId) < price) return { ok: false, reason: 'not-enough-gold', needed: price }
      const { mine, wood } = this.settled(row, nowMs)
      this.save(accountId, mine, wood, kind === 'miner' ? { miners: owned + 1 } : { lumberjacks: owned + 1 })
      this.pay(accountId, price)
      return { ok: true }
    })
  }

  // Ouvre la grille suivante de la mine : seulement quand la grille en cours est finie, contre de l'or.
  descend(accountId: string): WorkshopOutcome {
    return inTransaction(this.db, () => {
      const nowMs = this.now().getTime()
      const { mine, wood } = this.settled(this.row(accountId), nowMs)
      if (mine.dug < mineCells(mine.depth)) return { ok: false, reason: 'mine-not-finished' }
      const price = descentCost(mine.depth)
      if (price === null || mine.depth >= MINE_MAX_DEPTH) return { ok: false, reason: 'max-depth' }
      if (this.gold(accountId) < price) return { ok: false, reason: 'not-enough-gold', needed: price }
      this.save(accountId, descend(mine, nowMs), wood)
      this.pay(accountId, price)
      return { ok: true }
    })
  }

  // Agrandit l'entrepôt d'un niveau, contre de l'or.
  upgradeWarehouse(accountId: string): WorkshopOutcome {
    return inTransaction(this.db, () => {
      const nowMs = this.now().getTime()
      const row = this.row(accountId)
      const price = warehouseUpgradePrice(row.warehouse)
      if (price === null) return { ok: false, reason: 'max-warehouse' }
      if (this.gold(accountId) < price) return { ok: false, reason: 'not-enough-gold', needed: price }
      const { mine, wood } = this.settled(row, nowMs)
      this.save(accountId, mine, wood, { warehouse: row.warehouse + 1 })
      this.pay(accountId, price)
      return { ok: true }
    })
  }
}
