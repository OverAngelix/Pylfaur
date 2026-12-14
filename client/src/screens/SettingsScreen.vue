<script setup lang="ts">
import VolumeSliders from '../components/VolumeSliders.vue'
import type { Settings } from '../settings.ts'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

// Chaque curseur et chaque interrupteur s'enregistre tout de suite : le parent écrit dans le magasin de réglages.
defineProps<{ settings: Readonly<Settings> }>()
defineEmits<{ change: [patch: Partial<Settings>]; back: [] }>()

interface Option {
  key: 'vibration' | 'showFps' | 'reduceMotion' | 'backdrop3d'
  label: string
  description: string
  icon: IconName
}

const GROUPS: readonly { title: string; options: readonly Option[] }[] = [
  {
    title: 'Jeu',
    options: [
      { key: 'vibration', label: 'Vibrations', description: 'Le téléphone vibre quand ton héros est touché. Sans effet sur iPhone.', icon: 'vibrate' },
      { key: 'showFps', label: 'Afficher les FPS', description: 'Compteur d’images par seconde pendant un raid, utile pour repérer un appareil trop lent.', icon: 'bolt' },
    ],
  },
  {
    title: 'Affichage',
    options: [
      { key: 'reduceMotion', label: 'Animations réduites', description: 'Fige le décor, coupe les animations, la secousse et les éclats du raid.', icon: 'sparkle' },
      { key: 'backdrop3d', label: 'Décor animé', description: 'Désactive-le pour économiser la batterie : la citadelle reste, sans braises ni lumières qui bougent.', icon: 'castle' },
    ],
  },
]
</script>

<template>
  <main class="screen list-screen settings-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Réglages</h2>
      <span></span>
    </header>

    <section class="settings-group">
      <h3 class="settings-group-title">Son</h3>
      <VolumeSliders class="settings-volumes" :settings="settings" @change="$emit('change', $event)" />
    </section>

    <section v-for="group in GROUPS" :key="group.title" class="settings-group">
      <h3 class="settings-group-title">{{ group.title }}</h3>
      <ul class="list-items">
        <li v-for="option in group.options" :key="option.key">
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
    </section>
    <p class="list-note">Les réglages sont gardés sur cet appareil.</p>
  </main>
</template>
