export type AchievementIcon = 'scroll' | 'barricade' | 'wall' | 'gate' | 'castle' | 'hero' | 'shield' | 'swords' | 'deathblow' | 'dash' | 'quake' | 'fury' | 'camouflage' | 'bow' | 'volley' | 'bolt' | 'trap' | 'bind' | 'poison' | 'staff' | 'rift' | 'thunder' | 'halo' | 'snow' | 'chain' | 'sanctuary' | 'chest' | 'skull' | 'crown' | 'trophy' | 'sparkle' | 'hourglass' | 'heart' | 'sword' | 'barrier' | 'spikes' | 'play' | 'anvil'
export interface Achievement {
  id: string
  metric: string
  group: string
  name: string
  description: string
  icon: AchievementIcon
  target: number
  gold: number
}
export interface AchievementProgress { value: number; claimed: boolean }
export type AchievementBook = Record<string, AchievementProgress>

function series(metric: string, group: string, description: (n: number) => string, rows: [number, string, number, AchievementIcon][]): Achievement[] {
  return rows.map(([target, name, gold, icon]) => ({ id: metric + '-' + target, metric, group, icon, name, description: description(target), target, gold }))
}
const heroes = [
  {
    id: 'sword', group: 'Épéiste',
    motifs: ['hero', 'shield', 'swords', 'deathblow', 'dash', 'quake', 'fury'],
    levels: ['Soldat', 'Capitaine', 'Général', 'Héros de la lame'],
    skills: ['La botte secrète', 'Le fer et la manière', 'L’art du duel'],
  },
  {
    id: 'archer', group: 'Archer',
    motifs: ['camouflage', 'bow', 'volley', 'bolt', 'trap', 'bind', 'poison'],
    levels: ['Éclaireur', 'Tireur d’élite', 'Maître archer', 'Flèche légendaire'],
    skills: ['À l’affût', 'Trois cordes à mon arc', 'Carquois sans fond'],
  },
  {
    id: 'mage', group: 'Mage',
    motifs: ['staff', 'rift', 'thunder', 'halo', 'snow', 'chain', 'sanctuary'],
    levels: ['Magicien', 'Arcaniste', 'Archimage', 'Héros des arcanes'],
    skills: ['Première rune', 'Sortilèges en chaîne', 'Le grimoire complet'],
  },
] as const
export const ACHIEVEMENTS: readonly Achievement[] = [
  ...series('published', 'Château', () => 'Publie ton premier château.', [[1, 'Le maître des lieux', 25, 'scroll']]),
  ...series('castle', 'Château', n => 'Améliore ton château au niveau ' + n + '.', [[2,'Fortin',50, 'barricade'],[4,'Bastion',100, 'wall'],[7,'Forteresse',250, 'gate'],[10,'Citadelle',500, 'castle']]),
  ...heroes.flatMap(({ id, group, motifs, levels, skills }) => [
    ...series(id, group, n => 'Atteins le niveau ' + n + ' avec ce héros.', [
      [5, levels[0], 25, motifs[0]], [15, levels[1], 75, motifs[1]],
      [30, levels[2], 150, motifs[2]], [50, levels[3], 300, motifs[3]],
    ]),
    ...series(id + '-skills', group, n => 'Débloque ' + n + (n === 1 ? ' compétence supplémentaire.' : ' compétences supplémentaires différentes.'), [
      [1, skills[0], 25, motifs[4]], [3, skills[1], 75, motifs[5]], [6, skills[2], 150, motifs[6]],
    ]),
  ]),
  ...series('wins', 'Raids', n => n === 1 ? 'Remporte ton premier pillage.' : 'Remporte ' + n + ' raids offensifs.', [[1,'Premier pillage',25, 'chest'],[10,'Aguerri',50, 'skull'],[50,'Vétéran des raids',150, 'crown'],[100,'Conquérant',300, 'trophy']]),
  ...series('classes', 'Raids', () => 'Remporte un raid avec chacune des trois classes.', [[3,'Trois héros, trois victoires',75, 'sparkle']]),
  ...series('wire', 'Raids', () => 'Atteins le coffre dans les cinq dernières secondes.', [[1,'Sur le fil',75, 'hourglass']]),
  ...series('untouched', 'Raids', () => 'Remporte un raid sans perdre de points de vie.', [[1,'Intouchable',100, 'heart']]),
  ...series('basic', 'Raids', () => 'Remporte un raid sans lancer de compétence.', [[1,'Pas de magie, pas de problème',50, 'sword']]),
  ...series('defense', 'Défense', () => 'Fais échouer un assaillant par défaite ou temps écoulé.', [[1,'Ils ne passeront pas',50, 'barrier']]),
  ...series('traps', 'Défense', () => 'Fais subir les effets de trois types de pièges au cours d’un même raid.', [[3,'Zone interdite',100, 'spikes']]),
  ...series('watched', 'Défense', () => 'Regarde jusqu’au résultat un replay de ton château attaqué.', [[1,'Surveillance vidéo',25, 'play']]),
  ...series('workers', 'Atelier', () => 'Recrute un mineur et un bûcheron en plus des travailleurs de départ.', [[2,'Double emploi',50, 'anvil']]),
]
