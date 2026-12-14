<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSettings } from '../use-settings.ts'
import Icon from '../ui/Icon.vue'
import VolumeSliders from './VolumeSliders.vue'

// Bouton haut-parleur posé sur le raid, le replay et l'éditeur : ouvre les deux curseurs sans quitter l'écran.
const { settings, update } = useSettings()
const open = ref(false)
const silent = computed(() => settings.value.musicVolume === 0 && settings.value.sfxVolume === 0)

function toggle(event: MouseEvent): void {
  open.value = !open.value
  // Après un clic, le bouton ne garde pas le focus : la barre d'attaque (espace) ne doit pas le réactiver.
  if (event.detail > 0) (event.currentTarget as HTMLButtonElement).blur()
}
</script>

<template>
  <div class="volume-menu">
    <button type="button" class="volume-toggle btn btn-ghost btn-small" data-action="volume" title="Volume" aria-label="Volume" :aria-expanded="open" @click="toggle">
      <Icon :name="silent ? 'mute' : 'sound'" />
    </button>
    <div v-if="open" class="volume-panel">
      <VolumeSliders :settings="settings" @change="update" />
    </div>
  </div>
</template>
