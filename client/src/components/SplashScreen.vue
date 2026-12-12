<script setup lang="ts">
import { computed } from 'vue'
import Icon from '../ui/Icon.vue'

// Écran de démarrage : le titre, une barre de progression et l'étape en cours.
const props = defineProps<{ progress: number; label: string }>()
const percent = computed(() => Math.round(Math.min(1, Math.max(0, props.progress)) * 100))
</script>

<template>
  <div class="splash" role="status" aria-live="polite" aria-busy="true">
    <div class="splash-center">
      <span class="menu-crest" aria-hidden="true"><Icon name="castle" /></span>
      <h1 class="menu-title">Castle Raid</h1>
      <div class="splash-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="percent" aria-label="Chargement">
        <div class="splash-bar-fill" :style="{ width: `${percent}%` }"></div>
      </div>
      <p class="splash-label">{{ label }}</p>
    </div>
  </div>
</template>
