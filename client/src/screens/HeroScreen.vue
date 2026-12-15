<script setup lang="ts">
import { HERO_IDS, HEROES, MAX_HERO_LEVEL } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import type { HeroState } from '../profile-api.ts'
import { HERO_INFO, cooldownSeconds, speedInTiles } from '../hero-info.ts'
import Banner from '../components/Banner.vue'
import Icon from '../ui/Icon.vue'

// `hero` : héros actuellement choisi. Choisir un autre l'enregistre tout de suite (le parent s'en charge).
defineProps<{ hero: HeroId; progress: Record<HeroId, HeroState>; busy?: boolean; error?: string }>()
defineEmits<{ select: [hero: HeroId]; talents: [hero: HeroId]; back: [] }>()

// La barre d'expérience d'un héros : avancée dans son niveau, et pourquoi il ne monte plus quand le château le retient.
const percent = (p: HeroState): number => (p.xpForNext > 0 ? Math.round((p.xpInLevel / p.xpForNext) * 100) : 100)
const barText = (p: HeroState): string => (p.level >= MAX_HERO_LEVEL ? 'Niveau maximum' : `${p.xpInLevel} / ${p.xpForNext} XP`)
const held = (p: HeroState): boolean => p.level >= p.cap && p.cap < MAX_HERO_LEVEL
// Points d'arbre pas encore dépensés.
const free = (p: HeroState): number => p.points.total - p.points.spent
</script>

<template>
  <main class="screen list-screen hero-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Mon héros</h2>
      <span></span>
    </header>

    <p class="list-note hero-note">Le héros choisi sert pour tous tes prochains raids. Tu peux en changer à tout moment.</p>
    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>

    <ul class="list-items hero-cards">
      <li v-for="id in HERO_IDS" :key="id">
        <button
          type="button"
          class="hero-card"
          :class="{ 'hero-card-chosen': id === hero }"
          :data-hero="id"
          :data-chosen="id === hero"
          :disabled="busy"
          @click="$emit('select', id)"
        >
          <span class="hero-figure" aria-hidden="true">
            <img class="hero-portrait" :src="`/portraits/${id}.webp`" alt="" width="560" height="720" loading="lazy" decoding="async" />
          </span>
          <span class="hero-head">
            <span class="hero-card-title">
              <span class="hero-name">{{ HERO_INFO[id].name }}</span>
              <span class="hero-role">{{ HERO_INFO[id].role }}</span>
              <span v-if="id === hero" class="hero-chosen-mark"><Icon name="check" />choisi</span>
            </span>
            <span class="hero-stats">
              <span class="chip chip-hp"><Icon name="heart" />{{ HEROES[id].maxHp }} PV</span>
              <span class="chip chip-speed"><Icon name="bolt" />{{ speedInTiles(id) }} cases/s</span>
            </span>
            <span class="hero-xp" :data-blocked="progress[id].blocked" data-test="xp">
              <span class="hero-level" data-test="level">Niveau {{ progress[id].level }}</span>
              <span
                class="hero-xp-bar"
                role="progressbar"
                :aria-label="`Expérience de ${HERO_INFO[id].name}`"
                :aria-valuenow="progress[id].xpInLevel"
                aria-valuemin="0"
                :aria-valuemax="progress[id].xpForNext"
              >
                <i :style="{ width: `${percent(progress[id])}%` }"></i>
              </span>
              <span class="hero-xp-text" data-test="xp-text">{{ barText(progress[id]) }}</span>
            </span>
            <span v-if="held(progress[id])" class="hero-xp-note" data-test="held">
              Niveau maximal du château ({{ progress[id].cap }}) : améliore-le à l’Atelier pour continuer à monter.
            </span>
          </span>
          <span class="hero-body">
            <span class="hero-attack"><Icon name="swords" />{{ HERO_INFO[id].attack }}</span>
            <span v-for="(skill, i) in HERO_INFO[id].skills" :key="skill.name" class="hero-skill">
              <span class="hero-skill-icon" aria-hidden="true"><Icon :name="skill.icon" /></span>
              <span class="hero-skill-text"><strong>{{ i + 1 }} · {{ skill.name }}</strong> ({{ cooldownSeconds(id, i) }} s) : {{ skill.description }}</span>
            </span>
            <span class="hero-triangle">Fort contre : {{ HERO_INFO[HERO_INFO[id].strongAgainst].name }}</span>
          </span>
        </button>
        <button type="button" class="btn hero-talents" :data-hero="id" data-action="talents" @click="$emit('talents', id)">
          <Icon name="sparkle" />Arbre de talents
          <span v-if="free(progress[id]) > 0" class="hero-points" data-test="free-points">{{ free(progress[id]) }} point{{ free(progress[id]) > 1 ? 's' : '' }} à dépenser</span>
        </button>
      </li>
    </ul>
  </main>
</template>
