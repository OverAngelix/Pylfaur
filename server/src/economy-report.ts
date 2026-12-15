import { CASTLE_LEVELS, MAX_RAIDS_PER_WINDOW, simulateProgression } from '@pylfaur/sim'

// `npm run economy` : en combien de jours un joueur atteint chaque niveau, selon son rythme (tableau Markdown pour le suivi).
// Options : --win=0.7 (part de raids gagnés), --fill=0.6 (part du plafond que contient un trésor pillé).
const arg = (name: string, fallback: number): number => Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback)
const winRate = arg('win', 0.7)
const treasureFill = arg('fill', 0.6)
const rhythms = [
  { label: 'occasionnel', raidsPerDay: 3 },
  { label: 'régulier', raidsPerDay: 8 },
  { label: 'assidu', raidsPerDay: MAX_RAIDS_PER_WINDOW },
] as const

const runs = rhythms.map((r) => simulateProgression({ raidsPerDay: r.raidsPerDay, winRate, treasureFill, maxDays: 730 }))
const days = (hours: number | null): string => (hours === null ? '> 2 ans' : hours < 24 ? `${(hours / 24).toFixed(1)} j` : `${Math.round(hours / 24)} j`)

console.log(`Hypothèses : ${Math.round(winRate * 100)} % de raids gagnés, trésors pillés remplis à ${Math.round(treasureFill * 100)} %, châteaux du même niveau.\n`)
console.log(`| Niveau | Or | Bois | Pierre | ${rhythms.map((r) => `${r.label} (${r.raidsPerDay}/j)`).join(' | ')} |`)
console.log(`|---|---|---|---|${rhythms.map(() => '---').join('|')}|`)
for (const def of CASTLE_LEVELS.slice(1)) {
  const cells = runs.map((run) => days(run.find((r) => r.level === def.level)?.hours ?? null))
  console.log(`| ${def.level} | ${def.upgrade?.gold} | ${def.upgrade?.wood} | ${def.upgrade?.stone} | ${cells.join(' | ')} |`)
}
