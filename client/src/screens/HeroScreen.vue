<script setup lang="ts">
import { HERO_IDS, HEROES } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import { HERO_INFO, cooldownSeconds, speedInTiles } from '../hero-info.ts'
import Banner from '../components/Banner.vue'
import Icon from '../ui/Icon.vue'

// `hero` : héros actuellement choisi. Choisir un autre l'enregistre tout de suite (le parent s'en charge).
defineProps<{ hero: HeroId; busy?: boolean; error?: string }>()
defineEmits<{ select: [hero: HeroId]; back: [] }>()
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
      </li>
    </ul>
  </main>
</template>
