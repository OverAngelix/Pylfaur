<script setup lang="ts">
import { computed } from 'vue'
import { MATERIALS_PER_HOUR_PER_LEVEL, MAX_LEVEL, TREASURE_INCOME_PERCENT_PER_HOUR, canUpgrade, levelDef, newContentAt, nextUpgrade } from '@pylfaur/sim'
import type { Profile } from '../profile-api.ts'
import Banner from '../components/Banner.vue'
import LevelGauge from '../components/LevelGauge.vue'
import Icon from '../ui/Icon.vue'

const props = defineProps<{ profile: Profile; busy?: boolean; error?: string; done?: string }>()
defineEmits<{ upgrade: []; back: [] }>()

const current = computed(() => levelDef(props.profile.level))
const next = computed(() => nextUpgrade(props.profile.level))
const nextDef = computed(() => (next.value ? levelDef(next.value.level) : null))
const missingGold = computed(() => Math.max(0, (next.value?.gold ?? 0) - props.profile.gold))
const missingMaterials = computed(() => Math.max(0, (next.value?.materials ?? 0) - props.profile.materials))
const affordable = computed(() => canUpgrade(props.profile.level, props.profile.gold, props.profile.materials))
const newContent = computed(() => (next.value ? newContentAt(next.value.level) : []))

// Ce qui empêche de monter, dit simplement.
const blocker = computed(() => {
  if (!next.value) return 'Ton château est au niveau maximum.'
  const parts: string[] = []
  if (missingGold.value > 0) parts.push(`${missingGold.value} or`)
  if (missingMaterials.value > 0) parts.push(`${missingMaterials.value} matériaux`)
  return parts.length > 0 ? `Il te manque ${parts.join(' et ')}.` : null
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
      <span class="chip chip-materials" data-test="materials" title="Matériaux : le château en produit chaque heure, et les raids gagnés en rapportent">
        <Icon name="materials" />{{ profile.materials }} matériaux
      </span>
    </p>

    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>
    <Banner v-else-if="done" kind="success" class="list-error" data-test="done">{{ done }}</Banner>

    <section class="card workshop-card" data-test="current">
      <h3 class="workshop-title"><Icon name="castle" />Ton château · niveau {{ profile.level }} <span class="workshop-max">/ {{ MAX_LEVEL }}</span></h3>
      <LevelGauge :level="profile.level" :max="MAX_LEVEL" />
      <ul class="workshop-facts">
        <li data-fact="rooms"><Icon name="room" /><span><strong>{{ current.rooms }}</strong> salles au maximum</span></li>
        <li data-fact="budget"><Icon name="shield" /><span><strong>{{ current.budget }}</strong> points de défense</span></li>
        <li data-fact="cap"><Icon name="coin" /><span><strong>{{ current.treasureCap }}</strong> or de trésor au plus ({{ (current.treasureCap * TREASURE_INCOME_PERCENT_PER_HOUR) / 100 }} or par heure)</span></li>
        <li data-fact="income"><Icon name="materials" /><span><strong>{{ MATERIALS_PER_HOUR_PER_LEVEL * profile.level }}</strong> matériaux par heure (jusqu’à {{ profile.materialsCap }})</span></li>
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
        <span class="chip chip-materials" :class="{ 'chip-short': missingMaterials > 0 }" data-test="price-materials"><Icon name="materials" />{{ next.materials }} matériaux</span>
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
