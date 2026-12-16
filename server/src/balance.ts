import { ARCHETYPES, BUILD_LEVELS, HARD_SCENARIOS, HERO_IDS, HEROES, PLAYABLE_LIMITS, SCENARIOS, benchmark, planBuild, spentPoints, validateCastle, winRate } from '@pylfaur/sim'
import type { BotStyle, Report, Scenario } from '@pylfaur/sim'
import { TESTERS } from './seed-data.ts'

// `npm run balance` : taux de victoire des robots de chaque classe, en tableaux Markdown à coller dans le suivi.
// Options : --seeds=N (graines par cas, 10 par défaut), --testers (ajoute les faux joueurs).
const seedCount = Number(process.argv.find((a) => a.startsWith('--seeds='))?.slice(8) ?? 10)
const withTesters = process.argv.includes('--testers')
const seeds = Array.from({ length: seedCount }, (_, i) => i + 1)

function table(title: string, scenarios: readonly Scenario[], style: BotStyle): void {
  const report: Report = benchmark(scenarios, seeds, style)
  console.log(`\n### ${title}\n`)
  console.log(`| Scénario | Points | ${HERO_IDS.map((h) => `${h} (victoires · PV · s)`).join(' | ')} |`)
  console.log(`|---|---|${HERO_IDS.map(() => '---').join('|')}|`)
  for (const s of scenarios) {
    const cells = HERO_IDS.map((h) => {
      const t = report[h][s.id]!
      return t.wins === 0 ? `${t.wins}/${t.runs}` : `${t.wins}/${t.runs} · ${Math.round(t.hp / t.wins)} · ${Math.round(t.ticks / t.wins / 30)}`
    })
    console.log(`| ${s.label} | ${s.cost} | ${cells.join(' | ')} |`)
  }
  console.log(`| **Total** | | ${HERO_IDS.map((h) => `**${Math.round(100 * winRate(report, h))} %**`).join(' | ')} |`)
}

console.log(`Points de vie : ${HERO_IDS.map((h) => `${h} ${HEROES[h].maxHp}`).join(', ')} · ${seeds.length} graines par cas`)
table('Robots « combat »', SCENARIOS, 'fight')
table('Robots « rush » (ignorent les gardiens)', SCENARIOS, 'rush')

// Builds types : le taux de victoire de chaque archétype à chaque niveau de héros, avec le build de base en repère.
// « Durs » : trois châteaux de haut niveau (bastion, couloir de la mort, citadelle) que seul un héros bien monté doit battre.
function buildTable(): void {
  const pct = (r: Report, hero: (typeof HERO_IDS)[number]) => `${Math.round(100 * winRate(r, hero))} %`
  console.log('\n### Builds types (robots « combat », « rush » sur les châteaux ordinaires, « combat » sur les durs)\n')
  console.log('| Build | Niveau | Points | Combat | Rush | Durs |')
  console.log('|---|---|---|---|---|---|')
  for (const hero of HERO_IDS) {
    const row = (label: string, level: number, build?: ReturnType<typeof planBuild>) => {
      const b = build ? { [hero]: build } : {}
      const fight = benchmark(SCENARIOS, seeds, 'fight', [hero], b)
      const rush = benchmark(SCENARIOS, seeds, 'rush', [hero], b)
      const hard = benchmark(HARD_SCENARIOS, seeds, 'fight', [hero], b)
      console.log(`| ${label} | ${level} | ${build ? spentPoints(hero, build) : 0} | ${pct(fight, hero)} | ${pct(rush, hero)} | ${pct(hard, hero)} |`)
    }
    row(`${hero} sans build`, 1)
    for (const a of ARCHETYPES.filter((x) => x.hero === hero)) for (const level of BUILD_LEVELS) row(a.label, level, planBuild(hero, level, a.goals))
  }
}
if (process.argv.includes('--builds')) buildTable()

if (withTesters) {
  const testers: Scenario[] = []
  for (const t of TESTERS) {
    const v = validateCastle(t.plan, PLAYABLE_LIMITS)
    if (v.ok) testers.push({ id: t.username, label: `${t.username} (niv. ${t.level})`, room: v.room, cost: v.cost })
  }
  table('Faux joueurs, robots « combat »', testers, 'fight')
  table('Faux joueurs, robots « rush »', testers, 'rush')
}
