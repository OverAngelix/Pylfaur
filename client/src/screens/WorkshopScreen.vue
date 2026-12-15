<script setup lang="ts">
import { computed } from 'vue'
import { MAX_LEVEL, TREASURE_INCOME_PERCENT_PER_HOUR, canUpgrade, levelDef, newContentAt, nextUpgrade } from '@pylfaur/sim'
import type { Profile } from '../profile-api.ts'
import Banner from '../components/Banner.vue'
import LevelGauge from '../components/LevelGauge.vue'
import Icon from '../ui/Icon.vue'

const props = defineProps<{ profile: Profile; busy?: boolean; error?: string; done?: string }>()
defineEmits<{ upgrade: []; back: []; hire: [kind: 'miner' | 'lumberjack']; descend: []; warehouse: [] }>()

const current = computed(() => levelDef(props.profile.level))
const next = computed(() => nextUpgrade(props.profile.level))
const nextDef = computed(() => (next.value ? levelDef(next.value.level) : null))
const missingGold = computed(() => Math.max(0, (next.value?.gold ?? 0) - props.profile.gold))
const missingWood = computed(() => Math.max(0, (next.value?.wood ?? 0) - props.profile.wood))
const missingStone = computed(() => Math.max(0, (next.value?.stone ?? 0) - props.profile.stone))
const affordable = computed(() => canUpgrade(props.profile.level, props.profile.gold, props.profile.wood, props.profile.stone))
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
      <span class="chip chip-wood" data-test="wood" title="Bois : tes bûcherons en coupent, les raids gagnés en rapportent un peu"><Icon name="wood" />{{ profile.wood }} bois</span>
      <span class="chip chip-stone" data-test="stone" title="Pierre : tes mineurs en creusent, les raids gagnés en rapportent un peu"><Icon name="stone" />{{ profile.stone }} pierre</span>
    </p>

    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>
    <Banner v-else-if="done" kind="success" class="list-error" data-test="done">{{ done }}</Banner>

    <section class="card workshop-card" data-test="production">
      <h3 class="workshop-title"><Icon name="anvil" />Mine et clairière</h3>
      <ul class="workshop-facts">
        <li data-fact="miners">
          <Icon name="stone" />
          <span><strong>{{ shop.miners }} / {{ shop.maxMiners }}</strong> mineurs · {{ shop.stonePerHour }} pierre par heure</span>
          <button v-if="shop.minerPrice !== null" type="button" class="btn btn-small" data-action="hire-miner" :disabled="busy || !canAfford(shop.minerPrice)" @click="$emit('hire', 'miner')">
            +1 · {{ shop.minerPrice }} or
          </button>
        </li>
        <li data-fact="lumberjacks">
          <Icon name="wood" />
          <span><strong>{{ shop.lumberjacks }} / {{ shop.maxLumberjacks }}</strong> bûcherons · {{ shop.woodPerHour }} bois par heure</span>
          <button v-if="shop.lumberjackPrice !== null" type="button" class="btn btn-small" data-action="hire-lumberjack" :disabled="busy || !canAfford(shop.lumberjackPrice)" @click="$emit('hire', 'lumberjack')">
            +1 · {{ shop.lumberjackPrice }} or
          </button>
        </li>
        <li data-fact="mine">
          <Icon name="room" />
          <span>
            Profondeur <strong>{{ shop.mine.depth }}</strong> : <strong>{{ shop.mine.dug }} / {{ shop.mine.cells }}</strong> cases creusées
            <template v-if="shop.mine.status === 'finished'"> · grille finie, les mineurs attendent</template>
            <template v-else-if="shop.mine.status === 'full'"> · entrepôt plein, les mineurs attendent</template>
          </span>
          <button v-if="shop.mine.status === 'finished' && shop.mine.descentCost !== null" type="button" class="btn btn-small" data-action="descend" :disabled="busy || !canAfford(shop.mine.descentCost)" @click="$emit('descend')">
            Descendre · {{ shop.mine.descentCost }} or
          </button>
        </li>
        <li data-fact="warehouse">
          <Icon name="shield" />
          <span>Entrepôt niveau <strong>{{ shop.warehouse.level }}</strong> : <strong>{{ shop.warehouse.cap }}</strong> de chaque ressource au plus</span>
          <button v-if="shop.warehouse.price !== null" type="button" class="btn btn-small" data-action="warehouse" :disabled="busy || !canAfford(shop.warehouse.price)" @click="$emit('warehouse')">
            {{ shop.warehouse.nextCap }} · {{ shop.warehouse.price }} or
          </button>
        </li>
      </ul>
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
