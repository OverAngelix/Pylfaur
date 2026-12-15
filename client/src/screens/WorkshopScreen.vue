<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { MAX_LEVEL, TREASURE_INCOME_PERCENT_PER_HOUR, canUpgrade, levelDef, newContentAt, nextUpgrade } from '@pylfaur/sim'
import type { Profile } from '../profile-api.ts'
import { formatDuration } from '../format.ts'
import { clockOffset, liveWorkshop } from '../workshop-live.ts'
import { loadVisit, saveVisit, summaryText, visitSummary } from '../workshop-visit.ts'
import type { VisitSummary } from '../workshop-visit.ts'
import Banner from '../components/Banner.vue'
import LevelGauge from '../components/LevelGauge.vue'
import WorkshopMapCanvas from '../components/WorkshopMapCanvas.vue'
import Icon from '../ui/Icon.vue'

const props = defineProps<{ profile: Profile; busy?: boolean; error?: string; done?: string; reducedMotion?: boolean }>()
defineEmits<{ upgrade: []; back: []; hire: [kind: 'miner' | 'lumberjack']; descend: []; warehouse: [] }>()

const current = computed(() => levelDef(props.profile.level))
const next = computed(() => nextUpgrade(props.profile.level))
const nextDef = computed(() => (next.value ? levelDef(next.value.level) : null))
const missingGold = computed(() => Math.max(0, (next.value?.gold ?? 0) - props.profile.gold))

// L'Atelier en direct : les compteurs avancent chaque seconde au rythme exact du serveur (`workshop-live.ts`).
const receivedAt = ref(Date.now())
const tick = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
watch(() => props.profile, () => {
  receivedAt.value = Date.now()
  tick.value = receivedAt.value
})
const stockAtReceipt = computed(() => ({ wood: props.profile.wood, stone: props.profile.stone }))
const live = computed(() => liveWorkshop(stockAtReceipt.value, props.profile.workshop, tick.value + clockOffset(props.profile.workshop, receivedAt.value)))

// Les trois lieux de l'Atelier : un seul est affiché à la fois, avec ses actions.
type Zone = 'mine' | 'clearing' | 'warehouse'
const ZONES = [
  { id: 'mine', label: 'Mine', icon: 'stone' },
  { id: 'clearing', label: 'Clairière', icon: 'wood' },
  { id: 'warehouse', label: 'Entrepôt', icon: 'shield' },
] as const
const zone = ref<Zone>('mine')

// « Depuis ta dernière visite » : annoncé à l'ouverture, les stocks vus sont retenus en partant.
const summary = ref<VisitSummary | null>(null)
const rememberVisit = (): void => saveVisit(props.profile.username, { at: Date.now(), wood: live.value.wood, stone: live.value.stone })
onMounted(() => {
  summary.value = visitSummary(loadVisit(props.profile.username), { wood: live.value.wood, stone: live.value.stone }, Date.now())
  timer = setInterval(() => (tick.value = Date.now()), 1000)
  window.addEventListener('pagehide', rememberVisit)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  window.removeEventListener('pagehide', rememberVisit)
  rememberVisit()
})

const gauge = (amount: number): number => Math.min(100, Math.round((amount / props.profile.workshop.warehouse.cap) * 100))

// Ce que la carte annonce : quand la grille sera finie, quand l'entrepôt sera plein.
const mineEta = computed(() => {
  const ms = live.value.mineFinishMs
  if (ms === 0) return 'Grille finie : les mineurs attendent la descente.'
  if (props.profile.workshop.mine.status === 'full' || (ms === null && live.value.stone >= props.profile.workshop.warehouse.cap)) return 'Entrepôt plein : les mineurs attendent.'
  return ms === null ? 'Sans mineur, la grille n’avance pas.' : `Grille finie dans ${formatDuration(ms)}.`
})
const fullEta = (name: string, ms: number | null): string | null =>
  ms === null ? null : ms === 0 ? `Entrepôt plein de ${name}.` : `Entrepôt plein de ${name} dans ${formatDuration(ms)}.`
const lumberEta = computed(() =>
  props.profile.workshop.lumberjacks === 0 ? 'Sans bûcheron, aucun arbre ne tombe.' : `${props.profile.workshop.woodPerHour} bois par heure : les arbres repoussent à mesure.`,
)
const woodEta = computed(() => fullEta('bois', live.value.woodFullMs))
const stoneEta = computed(() => fullEta('pierre', live.value.stoneFullMs))

const missingWood = computed(() => Math.max(0, (next.value?.wood ?? 0) - live.value.wood))
const missingStone = computed(() => Math.max(0, (next.value?.stone ?? 0) - live.value.stone))
const affordable = computed(() => canUpgrade(props.profile.level, props.profile.gold, live.value.wood, live.value.stone))
// Un entrepôt plus petit que le prix ne pourra jamais le contenir : il faut l'agrandir avant.
const warehouseTooSmall = computed(() => !!next.value && Math.max(next.value.wood, next.value.stone) > props.profile.workshop.warehouse.cap)
const shop = computed(() => props.profile.workshop)
const canAfford = (price: number | null): boolean => price !== null && props.profile.gold >= price
const newContent = computed(() => (next.value ? newContentAt(next.value.level) : []))

// Ce qui empêche de monter, dit simplement.
const blocker = computed(() => {
  if (!next.value) return 'Ton château est au niveau maximum.'
  const parts: string[] = []
  if (missingGold.value > 0) parts.push(`${missingGold.value} or`)
  if (missingWood.value > 0) parts.push(`${missingWood.value} bois`)
  if (missingStone.value > 0) parts.push(`${missingStone.value} pierre`)
  const missing = parts.length > 0 ? `Il te manque ${parts.join(', ').replace(/, ([^,]*)$/, ' et $1')}.` : null
  if (warehouseTooSmall.value) return `${missing ?? ''} Ton entrepôt est trop petit pour ce prix : agrandis-le d’abord.`.trim()
  return missing
})

// Une ligne « avant → après » quand la valeur change, sinon la valeur seule.
const change = (before: number, after: number | undefined): string => (after === undefined || after === before ? String(before) : `${before} → ${after}`)
</script>

<template>
  <main class="screen list-screen workshop-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Atelier</h2>
      <span></span>
    </header>

    <p class="menu-stats workshop-stats">
      <span class="chip chip-gold" data-test="gold" title="Ta bourse"><Icon name="coin" />{{ profile.gold }} or</span>
      <span class="chip chip-wood" data-test="wood" title="Bois : tes bûcherons en coupent, les raids gagnés en rapportent un peu"><Icon name="wood" />{{ live.wood }} bois</span>
      <span class="chip chip-stone" data-test="stone" title="Pierre : tes mineurs en creusent, les raids gagnés en rapportent un peu"><Icon name="stone" />{{ live.stone }} pierre</span>
    </p>

    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>
    <Banner v-else-if="done" kind="success" class="list-error" data-test="done">{{ done }}</Banner>

    <Banner v-if="summary" kind="info" class="list-error" data-test="summary">{{ summaryText(summary) }}</Banner>

    <section class="card workshop-card workshop-zones" data-test="zones">
      <div class="auth-tabs" role="tablist">
        <button
          v-for="z in ZONES"
          :key="z.id"
          type="button"
          role="tab"
          :data-tab="z.id"
          :aria-selected="zone === z.id"
          :class="{ active: zone === z.id }"
          @click="zone = z.id"
        >
          <Icon :name="z.icon" />{{ z.label }}
        </button>
      </div>

      <div v-if="zone === 'mine'" class="workshop-zone" data-test="zone-mine">
        <h3 class="workshop-title"><Icon name="stone" />La mine · profondeur {{ live.mine.depth }}</h3>
        <WorkshopMapCanvas zone="mine" :workshop="profile.workshop" :stock="stockAtReceipt" :received-at="receivedAt" :reduced-motion="reducedMotion" />
        <ul class="workshop-eta">
          <li data-test="eta-mine">{{ mineEta }}</li>
          <li v-if="stoneEta" data-test="eta-stone">{{ stoneEta }}</li>
        </ul>
        <ul class="workshop-facts">
          <li data-fact="miners">
            <Icon name="stone" />
            <span><strong>{{ shop.miners }} / {{ shop.maxMiners }}</strong> mineurs · {{ shop.stonePerHour }} pierre par heure</span>
            <button v-if="shop.minerPrice !== null" type="button" class="btn btn-small" data-action="hire-miner" :disabled="busy || !canAfford(shop.minerPrice)" @click="$emit('hire', 'miner')">
              +1 · {{ shop.minerPrice }} or
            </button>
          </li>
          <li data-fact="mine">
            <Icon name="room" />
            <span>
              Profondeur <strong>{{ live.mine.depth }}</strong> : <strong>{{ live.mine.dug }} / {{ shop.mine.cells }}</strong> cases creusées
              <template v-if="shop.mine.status === 'finished'"> · grille finie, les mineurs attendent</template>
              <template v-else-if="shop.mine.status === 'full'"> · entrepôt plein, les mineurs attendent</template>
            </span>
            <button v-if="shop.mine.status === 'finished' && shop.mine.descentCost !== null" type="button" class="btn btn-small" data-action="descend" :disabled="busy || !canAfford(shop.mine.descentCost)" @click="$emit('descend')">
              Descendre · {{ shop.mine.descentCost }} or
            </button>
          </li>
        </ul>
      </div>

      <div v-else-if="zone === 'clearing'" class="workshop-zone" data-test="zone-clearing">
        <h3 class="workshop-title"><Icon name="wood" />La clairière</h3>
        <WorkshopMapCanvas zone="clearing" :workshop="profile.workshop" :stock="stockAtReceipt" :received-at="receivedAt" :reduced-motion="reducedMotion" />
        <ul class="workshop-eta">
          <li data-test="eta-lumber">{{ lumberEta }}</li>
        </ul>
        <ul class="workshop-facts">
          <li data-fact="lumberjacks">
            <Icon name="wood" />
            <span><strong>{{ shop.lumberjacks }} / {{ shop.maxLumberjacks }}</strong> bûcherons · {{ shop.woodPerHour }} bois par heure</span>
            <button v-if="shop.lumberjackPrice !== null" type="button" class="btn btn-small" data-action="hire-lumberjack" :disabled="busy || !canAfford(shop.lumberjackPrice)" @click="$emit('hire', 'lumberjack')">
              +1 · {{ shop.lumberjackPrice }} or
            </button>
          </li>
        </ul>
      </div>

      <div v-else class="workshop-zone" data-test="zone-warehouse">
        <h3 class="workshop-title"><Icon name="shield" />L’entrepôt · niveau {{ shop.warehouse.level }}</h3>
        <ul class="workshop-gauges">
          <li data-fact="gauge-wood">
            <Icon name="wood" />
            <div class="gauge" role="progressbar" aria-label="Bois en stock" :aria-valuenow="live.wood" aria-valuemin="0" :aria-valuemax="shop.warehouse.cap">
              <span class="gauge-fill gauge-wood" :style="{ width: `${gauge(live.wood)}%` }"></span>
            </div>
            <span class="gauge-value">{{ live.wood }} / {{ shop.warehouse.cap }}</span>
          </li>
          <li data-fact="gauge-stone">
            <Icon name="stone" />
            <div class="gauge" role="progressbar" aria-label="Pierre en stock" :aria-valuenow="live.stone" aria-valuemin="0" :aria-valuemax="shop.warehouse.cap">
              <span class="gauge-fill gauge-stone" :style="{ width: `${gauge(live.stone)}%` }"></span>
            </div>
            <span class="gauge-value">{{ live.stone }} / {{ shop.warehouse.cap }}</span>
          </li>
        </ul>
        <ul class="workshop-eta">
          <li v-if="woodEta" data-test="eta-wood">{{ woodEta }}</li>
          <li v-if="stoneEta" data-test="eta-stone">{{ stoneEta }}</li>
          <li v-if="!woodEta && !stoneEta" data-test="eta-none">Rien ne remplit ton entrepôt pour l’instant.</li>
        </ul>
        <ul class="workshop-facts">
          <li data-fact="warehouse">
            <Icon name="shield" />
            <span>Chaque ressource : <strong>{{ shop.warehouse.cap }}</strong> au plus</span>
            <button v-if="shop.warehouse.price !== null" type="button" class="btn btn-small" data-action="warehouse" :disabled="busy || !canAfford(shop.warehouse.price)" @click="$emit('warehouse')">
              {{ shop.warehouse.nextCap }} · {{ shop.warehouse.price }} or
            </button>
          </li>
        </ul>
      </div>
    </section>

    <section class="card workshop-card" data-test="current">
      <h3 class="workshop-title"><Icon name="castle" />Ton château · niveau {{ profile.level }} <span class="workshop-max">/ {{ MAX_LEVEL }}</span></h3>
      <LevelGauge :level="profile.level" :max="MAX_LEVEL" />
      <ul class="workshop-facts">
        <li data-fact="rooms"><Icon name="room" /><span><strong>{{ current.rooms }}</strong> salles au maximum</span></li>
        <li data-fact="budget"><Icon name="shield" /><span><strong>{{ current.budget }}</strong> points de défense</span></li>
        <li data-fact="cap"><Icon name="coin" /><span><strong>{{ current.treasureCap }}</strong> or de trésor au plus ({{ (current.treasureCap * TREASURE_INCOME_PERCENT_PER_HOUR) / 100 }} or par heure)</span></li>
      </ul>
    </section>

    <section v-if="next && nextDef" class="card workshop-card workshop-next" data-test="next">
      <h3 class="workshop-title"><Icon name="arrowUp" />Niveau {{ next.level }}</h3>
      <ul class="workshop-facts">
        <li data-fact="rooms"><Icon name="room" /><span><strong>{{ change(current.rooms, nextDef.rooms) }}</strong> salles</span></li>
        <li data-fact="budget"><Icon name="shield" /><span><strong>{{ change(current.budget, nextDef.budget) }}</strong> points de défense</span></li>
        <li data-fact="cap"><Icon name="coin" /><span><strong>{{ change(current.treasureCap, nextDef.treasureCap) }}</strong> or de trésor au plus</span></li>
        <li v-for="item in newContent" :key="item.kind" class="workshop-unlock" data-fact="unlock"><Icon name="sparkle" /><span>Débloque : <strong>{{ item.name }}</strong></span></li>
      </ul>
      <p class="workshop-price">
        <span class="chip chip-gold" :class="{ 'chip-short': missingGold > 0 }" data-test="price-gold"><Icon name="coin" />{{ next.gold }} or</span>
        <span class="chip chip-wood" :class="{ 'chip-short': missingWood > 0 }" data-test="price-wood"><Icon name="wood" />{{ next.wood }} bois</span>
        <span class="chip chip-stone" :class="{ 'chip-short': missingStone > 0 }" data-test="price-stone"><Icon name="stone" />{{ next.stone }} pierre</span>
      </p>
      <p v-if="blocker" class="workshop-blocker" data-test="blocker">{{ blocker }}</p>
      <button type="button" class="btn btn-primary workshop-upgrade" data-action="upgrade" :disabled="!affordable || busy" @click="$emit('upgrade')">
        <Icon name="anvil" />{{ busy ? 'Amélioration…' : `Passer au niveau ${next.level}` }}
      </button>
    </section>

    <section v-else class="card workshop-card" data-test="max">
      <h3 class="workshop-title"><Icon name="crown" />Niveau maximum</h3>
      <LevelGauge :level="profile.level" :max="MAX_LEVEL" />
      <p class="workshop-blocker workshop-done">Citadelle achevée : plus rien à améliorer pour l’instant.</p>
    </section>
  </main>
</template>
