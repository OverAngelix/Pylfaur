<script setup lang="ts">
import type { Settings } from '../settings.ts'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

// Chaque interrupteur s'enregistre tout de suite : le parent écrit dans le magasin de réglages.
defineProps<{ settings: Readonly<Settings> }>()
defineEmits<{ change: [patch: Partial<Settings>]; back: [] }>()

interface Option {
  key: keyof Settings
  label: string
  description: string
  icon: IconName
}

const OPTIONS: readonly Option[] = [
  { key: 'sound', label: 'Sons', description: 'Bruitages des raids, des replays et des menus.', icon: 'sound' },
  { key: 'music', label: 'Musique', description: 'La musique des menus et de l’éditeur.', icon: 'music' },
  { key: 'vibration', label: 'Vibrations', description: 'Le téléphone vibre quand ton héros est touché. Sans effet sur iPhone.', icon: 'vibrate' },
  { key: 'showFps', label: 'Afficher les FPS', description: 'Compteur d’images par seconde pendant un raid, utile pour repérer un appareil trop lent.', icon: 'bolt' },
  { key: 'reduceMotion', label: 'Animations réduites', description: 'Fige le décor, coupe les animations, la secousse et les éclats du raid.', icon: 'sparkle' },
  { key: 'backdrop3d', label: 'Décor 3D animé', description: 'Désactive-le pour économiser la batterie : il ne reste qu’un simple ciel.', icon: 'castle' },
]
</script>

<template>
  <main class="screen list-screen settings-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Réglages</h2>
      <span></span>
    </header>

    <ul class="list-items">
      <li v-for="option in OPTIONS" :key="option.key">
        <button
          type="button"
          class="setting"
          role="switch"
          :data-setting="option.key"
          :aria-checked="settings[option.key]"
          @click="$emit('change', { [option.key]: !settings[option.key] })"
        >
          <span class="setting-icon" aria-hidden="true"><Icon :name="option.icon" /></span>
          <span class="setting-text">
            <span class="setting-label">{{ option.label }}</span>
            <span class="setting-desc">{{ option.description }}</span>
          </span>
          <span class="switch" :data-on="settings[option.key]" aria-hidden="true"></span>
        </button>
      </li>
    </ul>
    <p class="list-note">Les réglages sont gardés sur cet appareil.</p>
  </main>
</template>
