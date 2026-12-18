import type { Affinity, GuardianKind, HeroDef, HeroId, TrapKind } from './content.ts'
import type { Rng } from './rng.ts'

export interface Cell {
  x: number
  y: number
}

// Salle décodée : les coordonnées de cases sont des entiers, pas des unités.
export interface RoomTrap extends Cell {
  kind: TrapKind
}

export interface RoomGuardian extends Cell {
  kind: GuardianKind
}

export interface Room {
  width: number
  height: number
  walls: boolean[]
  start: Cell
  treasure: Cell
  barricades: Cell[]
  traps: RoomTrap[]
  guardians: RoomGuardian[]
}

export interface RaidInput {
  mx: number
  my: number
  attack: boolean
  // Compétence demandée (1 à SKILL_COUNT), 0 ou absente = aucune. Enregistrée dès maintenant, utilisée à partir de 4b.
  skill?: number
}

export type RaidStatus = 'running' | 'won' | 'dead' | 'timeout'

// Effets de durée du héros (épéiste et mage) : un seul bloc, nul au départ, qui n'entre dans l'empreinte que quand l'un d'eux est actif.
export const BUFF_KEYS = [
  // Soif de sang : ticks restants et PV rendus par coup.
  'lustTicks', 'lustHeal',
  // Fureur : ticks restants, vitesse d'attaque en plus (%), dégâts en plus par coup, coups donnés.
  'furyTicks', 'furySpeed', 'furyDamage', 'furyHits',
  // Soin étalé : PV restant à rendre et ticks sur lesquels.
  'regenLeft', 'regenTicks',
  // Frappe fatale en charge : ticks restants et emplacement (1 à 3).
  'blowTicks', 'blowSlot',
  // Le prochain coup fait ce multiple de dégâts (0 = rien) ; survie une fois par raid ; soin déclenché ; Tourbillons lancés.
  'boom', 'savedOnce', 'autoUsed', 'whirlCount',
  // Reflet : ticks restants ; prochaine attaque : dégâts en plus.
  'mirrorTicks', 'nextHit',
  // Brise-temps : ticks restants, recharge en plus (%), cumul ; Barrière qui se reforme : ticks d'attente.
  'timeTicks', 'timeRate', 'timeAcc', 'barrierWait',
  // Garde : ticks avant l'onde de fin.
  'guardWave',
] as const

export type BuffKey = (typeof BUFF_KEYS)[number]
export type HeroBuffs = Record<BuffKey, number>
export const emptyBuffs = (): HeroBuffs => Object.fromEntries(BUFF_KEYS.map((k) => [k, 0])) as HeroBuffs

// Un petit allié invoqué (Éveil des sentinelles) : il marche vers le gardien le plus proche et le frappe, puis disparaît.
export interface Ally {
  x: number
  y: number
  ticks: number
  cooldown: number
  // Dégâts par coup (points).
  power: number
  // Dégâts en plus (%) ; explose en disparaissant (dégâts en points, 0 = non) ; vitesse d'attaque en plus (%) ; soin du héros toutes les 2 s (PV).
  percent: number
  blast: number
  speed: number
  heal: number
}

export interface Hero {
  x: number
  y: number
  hp: number
  attackCooldown: number
  invulnTicks: number
  // Temps de recharge restant de chacune des compétences.
  skillCooldowns: [number, number, number]
  // Dernière direction demandée (valeurs d'entrée) : sert aux bonds et à l'éclair ; absente de l'empreinte, déduite des entrées.
  faceX: number
  faceY: number
  // Bond en cours : ticks restants et déplacement par tick.
  dashTicks: number
  dashX: number
  dashY: number
  // Immobilisé par une compétence (salve) : ticks restants pendant lesquels les déplacements sont ignorés.
  rootTicks: number
  // Salve en charge : la flèche part, et touche, quand l'immobilisation prend fin.
  charging: boolean
  // Reste des bonus de dégâts sur les gardiens (en centièmes de dixième) : un +6 % ne rajoute rien à un coup de 10 dixièmes, mais le reste
  // s'accumule d'un coup à l'autre et finit par donner un dixième de plus. Absent de l'empreinte tant qu'il est nul.
  damageCarry: number
  // Camouflage : ticks restants pendant lesquels les gardiens qui n'ont pas vu le héros ne le voient pas. Absent de l'empreinte tant qu'il est nul.
  camoTicks: number
  // Le camouflage n'a pas encore servi à tirer : le premier tir sous camouflage peut avoir un bonus.
  camoFresh: number
  // Vitesse en plus (pourcentage) pendant `hasteTicks` ticks après une compétence ; dégâts de la prochaine flèche en plus (points).
  hasteTicks: number
  hastePercent: number
  nextArrow: number
  // Charges d'une compétence : combien il en reste à lancer pendant la fenêtre ouverte par la première (par emplacement), et les ticks de cette fenêtre.
  chargeLeft: [number, number, number]
  chargeWindow: [number, number, number]
  // Salves qui restent à tirer dans un tir de barrage.
  volleyLeft: number
  // Gardiens en vue du héros (calculé à chaque tick, pas dans l'empreinte) et réduction de recharge de la compétence en train d'être lancée (transitoire).
  seen: number
  cooldownRebate: number
  // Flèches entravantes : combien de ses prochaines flèches immobilisent leur cible, et pendant combien de ticks.
  bindArrows: number
  bindRoot: number
  // Barrière d'énergie : dégâts qu'elle peut encore absorber, et ticks avant qu'elle disparaisse.
  barrier: number
  barrierTicks: number
  // Dernier éclat de compétence (rendu seulement, hors empreinte) : numéro 1 à 3 et tick, 0 / -1 si aucun.
  fxSkill: number
  fxTick: number
  // Où dessiner l'éclat : le héros, ou le point d'impact (boule de feu).
  fxX: number
  fxY: number
  // D'où part l'éclat (la boule de feu quitte le héros à cet endroit).
  fxFromX: number
  fxFromY: number
  // L'invulnérabilité vient d'une compétence (garde, roulade) et non d'un coup reçu : rendu seulement, hors empreinte.
  invulnFromSkill: boolean
  // Dernier tir de l'attaque à distance (rendu seulement, hors empreinte) : tick (-1 si aucun), départ et cible.
  shotTick: number
  shotFromX: number
  shotFromY: number
  shotToX: number
  shotToY: number
  buffs: HeroBuffs
  // Dernière chaîne d'éclairs (rendu seulement, hors empreinte) : positions x, y à la suite, et tick.
  fxPath: number[]
  fxPathTick: number
}

export interface Barricade extends Cell {
  hp: number
}

export interface Trap extends RoomTrap {
  phase: number
  // Piège désarmé par une compétence : ticks restants pendant lesquels il ne fait rien.
  disabledTicks: number
  // Mine déjà explosée.
  spent: boolean
  // Piège retourné par une compétence : ticks restants pendant lesquels il blesse les gardiens et plus le héros.
  turnedTicks: number
}

export interface Guardian {
  kind: GuardianKind
  // Position en unités (le gardien se déplace une fois alerté).
  x: number
  y: number
  // Points de vie en dixièmes ; 0 = vaincu (il reste dans la liste pour garder les indices).
  hp: number
  // A vu le héros (ou été touché) : poursuit jusqu'à la mort.
  alerted: boolean
  cooldown: number
  // Statuts, en ticks restants (0 = aucun) : étourdi (ne fait rien), immobilisé (ne bouge plus mais attaque encore), ralenti (de moitié),
  // empoisonné et brûlé (`poisonTenths`, `burnTenths` dixièmes de dégâts par seconde). Des statuts différents se cumulent, chacun a son minuteur ;
  // le même statut posé deux fois se renouvelle. Ils ne comptent dans l'empreinte que quand l'un d'eux est actif.
  stunTicks: number
  rootTicks: number
  slowTicks: number
  poisonTicks: number
  poisonTenths: number
  burnTicks: number
  burnTenths: number
  // Derniers coup reçu et coup donné (rendu seulement, hors empreinte).
  hitTick: number
  // Emprise : ticks restants sous le contrôle du héros, dégâts de l'explosion finale (points, 0 = aucune), dégâts en plus (%).
  dominateTicks: number
  dominateBlast: number
  dominatePower: number
  actTick: number
}

// Zone posée au sol par une compétence : un disque qui agit sur les gardiens dedans (et sur le héros pour le soin) tant qu'il dure.
export interface Zone {
  x: number
  y: number
  radius: number
  // Ticks restants avant qu'elle disparaisse.
  ticks: number
  // Une zone agit toutes les `period` ticks (la première fois tout de suite) ; `timer` est le compte à rebours jusqu'à la prochaine fois.
  period: number
  timer: number
  // À chaque fois : dégâts en points aux gardiens dedans (comme un coup du héros, bonus compris), ticks de statut donnés, soin du héros s'il est dedans.
  damage: number
  damagePercent: number
  slow: number
  root: number
  stun: number
  heal: number
  // Attraction : unités par tick vers le centre, à chaque tick.
  pull: number
  // Piège : agit une seule fois, au premier gardien qui entre, puis disparaît.
  trap: boolean
  // Pièges reliés : quand l'un d'eux se déclenche, tous les autres se déclenchent aussi.
  net: boolean
  // Sanctuaire : la zone suit le héros ; elle le protège des projectiles. Absents = non.
  follow?: boolean
  shield?: boolean
}

// Projectile d'un gardien archer : avance en ligne droite jusqu'à toucher le héros, un mur ou la fin de sa course.
export interface Projectile {
  x: number
  y: number
  vx: number
  vy: number
  ticks: number
  damage: number
  // Affinité du tireur : le triangle s'applique aux projectiles comme aux coups.
  affinity: Affinity
  // Rang du gardien qui l'a tiré (-1 : aucun) : la Barrière peut le lui renvoyer. Absent de l'empreinte.
  from: number
}

export interface RaidState {
  // Replays v1 à v3 : Flash suivait les collisions de marche.
  legacyFlash?: boolean
  report?: { damaged: boolean; cast: boolean; traps: Set<string> }
  // Classe jouée ; ses valeurs viennent de HEROES. Absent de l'empreinte : le replay l'annonce.
  heroId: HeroId
  // Le héros tel qu'il joue ce raid (compétences choisies et améliorées, bonus de l'arbre de talents) : c'est lui, pas la table de base, que lit la simulation.
  def: HeroDef
  tick: number
  status: RaidStatus
  rng: Rng
  hero: Hero
  barricades: Barricade[]
  traps: Trap[]
  guardians: Guardian[]
  projectiles: Projectile[]
  zones: Zone[]
  allies: Ally[]
}
