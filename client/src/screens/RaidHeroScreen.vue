<script setup lang="ts">
import { computed, ref } from 'vue'
import { HERO_IDS, SLOTS, skillOptions } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import type { HeroState } from '../profile-api.ts'
import { HERO_INFO, skillInfo } from '../hero-info.ts'
import Banner from '../components/Banner.vue'
import Icon from '../ui/Icon.vue'

const props = defineProps<{ defaultHero: HeroId; progress: Record<HeroId, HeroState>; owner?: string; busy?: boolean; error?: string }>()
defineEmits<{ launch: [hero: HeroId]; back: [] }>()

const selected = ref(props.defaultHero)
const pageSize = 3
const page = ref(Math.floor(HERO_IDS.indexOf(selected.value) / pageSize))
const pageCount = Math.ceil(HERO_IDS.length / pageSize)
const visibleHeroes = computed(() => HERO_IDS.slice(page.value * pageSize, (page.value + 1) * pageSize))
const selectedVisible = computed(() => visibleHeroes.value.includes(selected.value))

function equipped(id: HeroId) {
  return SLOTS.map(slot => {
    const options = skillOptions(id, slot)
    return skillInfo(id, (options[props.progress[id].build.slots[slot]] ?? options[0]!).id)
  })
}
</script>

<template>
  <main class="screen list-screen raid-hero-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" :disabled="busy" @click="$emit('back')"><Icon name="back" />Retour</button>
      <h2 class="panel-title">Choisir un héros</h2>
      <span></span>
    </header>
    <p v-if="owner" class="raid-hero-target"><Icon name="castle" /> Château de {{ owner }}</p>

    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>

    <ul class="hero-cards" aria-label="Héros du raid">
      <li v-for="id in visibleHeroes" :key="id" class="hero-card" :class="{ 'hero-card-chosen': id === selected }" :data-hero="id">
        <button type="button" class="hero-select" :aria-pressed="id === selected" :disabled="busy" @click="selected = id">
          <span class="hero-figure" aria-hidden="true">
            <img class="hero-portrait" :src="`/portraits/${id}.webp`" alt="" width="560" height="720" />
          </span>
          <span v-if="id === selected" class="hero-chosen-mark"><Icon name="check" />Sélectionné</span>
          <span class="hero-head">
            <strong class="hero-name">{{ HERO_INFO[id].name }}</strong>
            <span class="hero-role">{{ HERO_INFO[id].role }}</span>
            <span class="hero-level">Niveau {{ progress[id].level }}</span>
            <span v-if="id === defaultHero" class="hero-default">★ Par défaut</span>
            <span class="raid-hero-skills" aria-label="Compétences équipées">
              <span v-for="(skill, index) in equipped(id)" :key="index" class="hero-skill-icon" :title="skill?.name" :aria-label="skill?.name">
                <Icon :name="skill?.icon ?? 'sparkle'" />
              </span>
            </span>
          </span>
        </button>
      </li>
    </ul>

    <footer class="raid-hero-footer">
      <div v-if="pageCount > 1" class="hero-pages">
        <button type="button" class="btn btn-small" aria-label="Héros précédents" :disabled="busy || page === 0" @click="page--">‹</button>
        <span>{{ page + 1 }} / {{ pageCount }}</span>
        <button type="button" class="btn btn-small" aria-label="Héros suivants" :disabled="busy || page + 1 === pageCount" @click="page++">›</button>
      </div>
      <button type="button" class="btn btn-primary" :disabled="busy || !selectedVisible" data-action="launch" @click="$emit('launch', selected)">
        <Icon name="swords" />{{ busy ? 'Lancement…' : `Lancer le raid · ${HERO_INFO[selected].name}` }}
      </button>
    </footer>
  </main>
</template>
