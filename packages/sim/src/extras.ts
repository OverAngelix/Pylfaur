import type { HeroDef, SkillDef } from './content.ts'

// Bonus propres à une compétence : des valeurs nommées, posées par les nœuds de l'arbre (`param: 'extra'`) et lues par la simulation là où elles
// comptent. Elles s'additionnent sur les compétences équipées : un bonus d'une compétence qui n'est pas équipée ne compte pas.
// Un nœud dont la clé n'est pas dans cette liste est scellé : on y ajoute la clé quand la simulation sait la lire.
export const IMPLEMENTED_EXTRAS: ReadonlySet<string> = new Set([
  // Après la compétence : vitesse en plus pendant 2 s, dégâts de la prochaine flèche.
  'haste', 'nextArrow',
  // Camouflage.
  'camoKeep', 'camoHaste', 'camoFirstPercent', 'camoFirstBonus', 'noShootCamo',
  // Flèche entravante.
  'bindDamage', 'rootedVuln', 'bindFinisher', 'bindRange', 'bindNet',
  // Colère de foudre.
  'thunderChain', 'thunderBarricade', 'thunderStun', 'stunnedVuln', 'thunderStorm',
  // Flèche de poison.
  'plague', 'noHeal', 'epidemic',
  // Roulade : charges, poussière, fantôme.
  'charges', 'dust', 'ghost',
  // Repli.
  'retreatInvuln', 'retreatSlow', 'retreatTrap', 'retreatBlast',
  // Camouflage : les gardiens alertés perdent le héros.
  'camoLose',
  // Salve.
  'volleyZone', 'volleyInstant', 'chargeMove', 'volleyBarrage', 'sniper',
  // Piège de chasseur.
  'trapStun', 'trapSlow', 'trapRadius', 'trapNet',
  // Désamorçage.
  'turnTraps', 'reprogram', 'disarmRebate',
  // Tourbillon.
  'whirlWeak', 'whirlTwice', 'whirlLeech',
  // Séisme (le « stunnedVuln » est partagé avec l'archer).
  'quakeEcho', 'quakeCata', 'quakeLine',
  // Frappe fatale.
  'blowLow', 'blowRefund', 'blowDouble', 'blowExecute', 'blowPierce',
  // Garde.
  'riposte',
  // Second souffle.
  'healBarrier', 'healInvuln', 'healOver', 'healSlow', 'autoHeal',
  // Soif de sang.
  'lustSpeed', 'lustBarrier', 'lustHalf', 'lustKill', 'lustPain',
  // Charge.
  'chargeDamage', 'chargeStun', 'chargeBoom',
  // Fureur.
  'furySpeed', 'furyStun', 'furyKill', 'furyThird', 'furyLock', 'furyMove', 'furyPercent',
  // Éveil des sentinelles.
  'allyBoss', 'allyBlast', 'allySpeed', 'allyHeal', 'allyBuff',
  // Garde.
  'guardRoot', 'guardWave',
  // Éveil des sentinelles.
  'allyPercent',
  // Boule de feu.
  'fireZone', 'fireBurn', 'fireVsSlowed', 'fireBurst',
  // Nova de givre.
  'novaFreeze', 'novaChill', 'novaField',
  // Chaîne d'éclair.
  'chainStun', 'chainAll', 'chainBurn', 'chainKeep', 'chainEndless',
  // Flash.
  'blinkDamage', 'blinkWalls', 'blinkDecoy',
  // Faille.
  'riftStun', 'riftSlow', 'riftDamage', 'riftRoot', 'riftAll', 'riftFire',
  // Emprise.
  'dominateBlast', 'dominateHp', 'dominateDamage', 'dominateAura', 'dominateKamikaze',
  // Barrière.
  'barrierReflect', 'barrierSpeed', 'barrierBlast', 'barrierHeal', 'barrierAuto', 'barrierLock',
  // Sanctuaire.
  'sanctuaryRate', 'sanctuaryFollow', 'sanctuaryShield', 'sanctuaryDamage', 'sanctuarySlow',
  // Brise-temps (le « stunnedVuln » est partagé avec l'archer et l'épéiste).
  'timeRate',
])

// Durée de la vitesse gagnée après une compétence : 2 s.
export const HASTE_TICKS = 60

export const skillExtra = (skill: SkillDef, key: string): number => skill.extra?.[key] ?? 0

// La somme d'un bonus sur les compétences équipées.
export function extraOf(def: HeroDef, key: string): number {
  let total = 0
  for (const skill of def.skills) total += skill.extra?.[key] ?? 0
  return total
}
