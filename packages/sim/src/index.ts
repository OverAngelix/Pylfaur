export { CASTLE_VERSION, DEFAULT_CASTLE_LIMITS, GUARDIAN_MIN_START_DISTANCE, TILE_COSTS, castleCost, emptyCastle, validateCastle } from './castle.ts'
export type { CastleError, CastleErrorCode, CastleLimits, CastlePlan, CastleValidation } from './castle.ts'
export { playBot } from './bot.ts'
export type { BotRaid } from './bot.ts'
export * from './config.ts'
export {
  BLADE_HALF, BLADE_REACH, DAMAGE_TENTHS, DEFAULT_HERO, GLUE_SLOWDOWN, GUARDIANS, GUARDIAN_BY_CHAR, GUARDIAN_KINDS, GUARDIAN_VISION, HERO_AFFINITY,
  HERO_IDS, HEROES, PROJECTILE_HALF, PROJECTILE_SPEED, TRAPS, TRAP_BY_CHAR, TRAP_KINDS, isGuardianKind, isHeroId, isTrapKind, matchup, scaleDamage,
} from './content.ts'
export type {
  Affinity, AttackDef, GuardianDef, GuardianKind, GuardianRole, HeroDef, HeroId, SkillDef, SkillEffect, TrapBehavior, TrapDef, TrapKind,
} from './content.ts'
export { checkRaidAllowed, lootOf, regenerateTreasure, republishWaitMs, settleRaid, shieldUntilMs } from './economy.ts'
export type { RaidAttempt, RaidPermission, RaidRefusal, Settlement, SettlementInput, Treasure } from './economy.ts'
export { UNIT, isqrt } from './fixed.ts'
export { hashState } from './hash.ts'
export { createRng, nextU32, nextInt } from './rng.ts'
export type { Rng } from './rng.ts'
export { REPLAY_VERSION, InvalidReplayError, assertValidReplay, createInputRecorder, runRaid } from './replay.ts'
export type { InputChange, RaidResult, Replay } from './replay.ts'
export { DEMO_ROOM_ROWS, demoRoom, parseRoom } from './room.ts'
export { IDLE_INPUT, bladeCenter, createRaid, isTrapActive, normalizeInput, step } from './step.ts'
export type { Barricade, Cell, Guardian, Hero, Projectile, RaidInput, RaidState, RaidStatus, Room, RoomGuardian, RoomTrap, Trap } from './types.ts'
