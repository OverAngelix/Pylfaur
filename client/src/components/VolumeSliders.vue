<script setup lang="ts">
import { getSoundPlayer } from '../audio/sound-player.ts'
import type { Settings } from '../settings.ts'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

// Une piste pour la musique, une pour les effets ; à 0, la piste est coupée. Le parent enregistre chaque changement.
defineProps<{ settings: Readonly<Settings> }>()
const emit = defineEmits<{ change: [patch: Partial<Settings>] }>()

const TRACKS: readonly { key: 'musicVolume' | 'sfxVolume'; label: string; icon: IconName }[] = [
  { key: 'musicVolume', label: 'Musique', icon: 'music' },
  { key: 'sfxVolume', label: 'Effets sonores', icon: 'sound' },
]

const slide = (key: 'musicVolume' | 'sfxVolume', event: Event) => emit('change', { [key]: Number((event.target as HTMLInputElement).value) })

// Au lâcher : on fait entendre le niveau des effets, et le curseur rend la main au jeu.
function release(key: string, event: Event): void {
  if (key === 'sfxVolume') getSoundPlayer().play('click')
  ;(event.target as HTMLInputElement).blur()
}
</script>

<template>
  <div class="volumes">
    <label v-for="track in TRACKS" :key="track.key" class="volume" :data-volume="track.key">
      <span class="volume-head">
        <Icon :name="settings[track.key] === 0 ? 'mute' : track.icon" />
        <span class="volume-label">{{ track.label }}</span>
        <output class="volume-value">{{ settings[track.key] }} %</output>
      </span>
      <input
        type="range" class="volume-range" min="0" max="100" step="5"
        :value="settings[track.key]" :aria-label="track.label" :style="{ '--level': `${settings[track.key]}%` }"
        @input="slide(track.key, $event)" @change="release(track.key, $event)"
      />
    </label>
  </div>
</template>
