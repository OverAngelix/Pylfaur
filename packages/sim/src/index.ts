export {
  CASTLE_VERSION, DEFAULT_CASTLE_LIMITS, FREE_CASTLE_VERSION, GRAND_CASTLE_VERSION, PLAYABLE_LIMITS, GUARDIAN_MIN_START_DISTANCE, MIN_ROOMS, MODULAR_CASTLE_VERSION, ROOM_CASTLE_VERSION, TILE_COSTS,
  castleCost, emptyCastle, emptyModularCastle, emptyRoomCastle, planCost, tileCostAt,
  upgradeCastlePlan, validateCastle,
} from './castle.ts'
export type { CastleError, CastleErrorCode, CastleLimits, CastlePlan, CastleValidation } from './castle.ts'
export { playBot } from './bot.ts'
export { playStyled } from './bots.ts'
export type { BotStyle } from './bots.ts'
export { HARD_SCENARIOS, SCENARIOS, benchmark, pathTo, planBuild, winRate } from './balance.ts'
export type { Archetype, Report, Scenario, Tally } from './balance.ts'
export { ARCHETYPES, BUILD_LEVELS } from './archetypes.ts'
export type { BotRaid } from './bot.ts'
export * from './config.ts'
export {
  BLADE_HALF, BLADE_REACH, DAMAGE_TENTHS, DEFAULT_HERO, GLUE_SLOWDOWN, GUARDIANS, GUARDIAN_BY_CHAR, GUARDIAN_KINDS, GUARDIAN_VISION, HERO_AFFINITY,
  HERO_IDS, HEROES, PROJECTILE_HALF, PROJECTILE_SPEED, TRAPS, TRAP_BY_CHAR, TRAP_KINDS, isGuardianKind, isHeroId, isTrapKind, matchup, scaleDamage,
} from './content.ts'
export type {
  Affinity, AttackDef, GuardianDef, GuardianKind, GuardianRole, HeroDef, HeroId, SkillDef, SkillEffect, TrapBehavior, TrapDef, TrapKind,
} from './content.ts'
export {
  checkRaidAllowed, lootOf, regenerateTreasure, republishWaitMs, settleRaid, shieldUntilMs,
} from './economy.ts'
export { CASTLE_LEVELS, CONTENT_UNLOCKS, MAX_LEVEL, canUpgrade, isValidLevel, levelDef, limitsForLevel, newContentAt, nextUpgrade, treasureCapOf, unlockedChars } from './levels.ts'
export type { LevelDef } from './levels.ts'
export {
  LUMBERJACK_WOOD_PER_HOUR, MAX_WAREHOUSE, MINER_CELLS_PER_HOUR, MINE_FIRST_SIDE, MINE_MAX_DEPTH, MINE_MAX_SIDE, START_WORKERS, WAREHOUSE_LEVELS, WORKER_KINDS,
  advanceMine, advanceWood, descend, descentCost, maxWorkers, mineCells, mineRemainingMs, mineSide, mineStatus, stockFullMs, raidLoot, stonePerCell, stonePerHour, warehouseCap, warehouseLevelFor,
  warehouseUpgradePrice, woodPerHour, workerPrice,
} from './workshop.ts'
export type { MineState, MineStatus, WorkerKind } from './workshop.ts'
export { simulateProgression } from './progression.ts'
export type { LevelReached, ProgressionOptions } from './progression.ts'
export type { RaidAttempt, RaidPermission, RaidRefusal, Settlement, SettlementInput, Treasure } from './economy.ts'
export { damageGuardian, hurtHero } from './guardians.ts'
export { HASTE_TICKS, IMPLEMENTED_EXTRAS, extraOf, skillExtra } from './extras.ts'
export { POISON_PERIOD, burnGuardian, hasStatus, poisonGuardian, rootGuardian, slowGuardian, stunGuardian } from './statuses.ts'
export { MAX_ZONES, healHero, spawnZone } from './zones.ts'
export type { ZoneSpec } from './zones.ts'
export {
  KILL_XP, LEVELS_PER_CASTLE_LEVEL, RAID_XP_LOSS, RAID_XP_MIN_TICKS, RAID_XP_WIN, XP_BOOST, emptyKills, heroLevel, heroLevelCap, heroProgress, levelFromXp, raidExperience,
  raidKills, xpForLevel, xpToNext,
} from './experience.ts'
export type { HeroProgress, KillCount, RaidOutcome } from './experience.ts'
export { HERO_SKILLS, SLOTS, SLOT_COUNT, skillOptions } from './skills.ts'
export type { SlotIndex, SlotSkills } from './skills.ts'
export {
  BONUS_COST, DEFAULT_BUILD, KEY_COST, REFUND_GOLD_PER_POINT, MAX_HERO_LEVEL, POINTS_PER_LEVEL, RESPEC_GOLD_PER_SKILL, SKILL_COST, STRONG_COST, TALENTS, TALENT_EDGES, TALENT_HUB, TALENT_ROOTS, applyBuild,
  buildsEqual, buyTalent, canonicalBuild, checkBuildShape, isDefaultBuild, isSealed, pointsOfLevel, respecCost, spentPoints, talentNeighbors, talentNode, talentStatus,
  refundCostOf, refundTalent, skillModApplies, unlockedSkills, validateBuild,
} from './talents.ts'
export type { BuildCheck, BuyRefusal, BuyResult, HeroBuild, HeroStat, NodeData, RefundRefusal, RefundResult, SkillParam, TalentKind, TalentMod, TalentNode, TalentStatus, TalentTag, TreeData } from './talents.ts'
export { UNIT, isqrt } from './fixed.ts'
export { hashState } from './hash.ts'
export { createRng, nextU32, nextInt } from './rng.ts'
export type { Rng } from './rng.ts'
export { REPLAY_VERSION, InvalidReplayError, assertValidReplay, createInputRecorder, createReplayPlayer, runRaid, runRaidReport } from './replay.ts'
export type { InputChange, RaidResult, Replay, ReplayPlayer } from './replay.ts'
export { DEMO_ROOM_ROWS, demoRoom, parseRoom } from './room.ts'
export { IDLE_INPUT, bladeCenter, createRaid, inFront, isTrapActive, normalizeInput, rangedAttackTarget, step } from './step.ts'
export type { Ally, Barricade, Cell, Guardian, Hero, Projectile, RaidInput, RaidState, RaidStatus, Room, RoomGuardian, RoomTrap, Trap, Zone } from './types.ts'
export { BUFF_KEYS, emptyBuffs } from './types.ts'
export type { BuffKey, HeroBuffs } from './types.ts'
export {
  DEFAULT_MODULAR_ROOMS, DEFAULT_ROOMS, DEFAULT_TREASURE_CELL, DOOR_CLOSE_COST, ROOM_CASTLE_HEIGHT, ROOM_CASTLE_WIDTH, ROOM_COLS, ROOM_H, ROOM_ROWS, ROOM_SLOTS, ROOM_TEMPLATES,
  ROOM_TEMPLATE_IDS, ROOM_W, START_CELL, WALL_COST, MODULAR_COLS, MODULAR_ROWS, MODULAR_SLOTS, V5_ROWS, V5_SLOTS, defaultTreasureCellOf, emptyRoomRows, freeCellsPerRoom, gridOf, isRoomTemplateId, occupiedSlots, roomFloorCells,
  roomLayout, roomSlotAt, roomsConnected, slotOrigin, startCellOf,
} from './rooms.ts'
export type { CellInfo, CellKind, RoomGrid, RoomSlot, RoomTemplate, RoomTemplateId } from './rooms.ts'
export * from './achievements.ts'
