<script setup lang="ts">
import { ref } from 'vue'
import { isTouchPrimary } from '../input/pointer.ts'
import { ACTIONS, ACTION_NAMES, captureKey, conflict, keyLabel, type Action } from '../input/bindings.ts'
import VolumeSliders from '../components/VolumeSliders.vue'
import type { Settings } from '../settings.ts'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

// Chaque curseur et chaque interrupteur s'enregistre tout de suite : le parent écrit dans le magasin de réglages.
const props = defineProps<{ settings: Readonly<Settings> }>()
const emit = defineEmits<{ change: [patch: Partial<Settings>]; back: [] }>()

const editing = ref<Action | null>(null)
const message = ref('')
function start(action: Action, event: MouseEvent) {
  const button = event.currentTarget as HTMLButtonElement
  button.focus()
  editing.value = action
  message.value = 'Appuie sur une touche. Échap pour annuler.'
}
function stop() {
  editing.value = null
  message.value = ''
}
function capture(action: Action, event: KeyboardEvent) {
  if (editing.value !== action || event.code === 'Tab') return
  event.preventDefault()
  event.stopPropagation()
  if (event.repeat) return
  if (event.code === 'Escape') return stop()
  const key = captureKey(event)
  if (typeof key === 'string') { message.value = key; return }
  message.value = conflict(props.settings.bindings, action, key.code)
  if (message.value) return
  emit('change', { bindings: { ...props.settings.bindings, [action]: key } })
  stop()
}

interface Option {
  key: 'achievementNotices' | 'vibration' | 'showFps' | 'reduceMotion' | 'backdrop3d'
  label: string
  description: string
  icon: IconName
  // Sans écran tactile, l'option n'a pas de sens : elle n'est pas proposée.
  touchOnly?: boolean
}

const ALL_GROUPS: readonly { title: string; options: readonly Option[] }[] = [
  {
    title: 'Jeu',
    options: [
      { key: 'vibration', label: 'Vibrations', description: 'Le téléphone vibre quand ton héros est touché. Sans effet sur iPhone.', icon: 'vibrate', touchOnly: true },
      { key: 'showFps', label: 'Afficher les FPS', description: 'Compteur d’images par seconde pendant un raid, utile pour repérer un appareil trop lent.', icon: 'bolt' },
    ],
  },
  {
    title: 'Affichage',
    options: [
      { key: 'achievementNotices', label: 'Afficher les annonces de succès', description: 'Affiche les succès débloqués en bas à droite.', icon: 'trophy' },
      { key: 'reduceMotion', label: 'Animations réduites', description: 'Fige le décor, coupe les animations, la secousse et les éclats du raid.', icon: 'sparkle' },
      { key: 'backdrop3d', label: 'Décor animé', description: 'Désactive-le pour économiser la batterie : la citadelle reste, sans braises ni lumières qui bougent.', icon: 'castle' },
    ],
  },
]

const touch = isTouchPrimary()
const GROUPS = ALL_GROUPS.map((group) => ({ ...group, options: group.options.filter((option) => touch || !option.touchOnly) }))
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
    <section class="settings-group">
      <h3 class="settings-group-title">Commandes clavier</h3>
      <ul class="list-items">
        <li v-for="action in ACTIONS" :key="action">
          <button type="button" class="setting" :data-binding="action" @click="start(action, $event)" @keydown="capture(action, $event)" @blur="stop">
            <span class="setting-text">{{ ACTION_NAMES[action] }}</span>
            <kbd>{{ editing === action ? '…' : keyLabel(settings.bindings, action) }}</kbd>
          </button>
        </li>
      </ul>
      <p role="status" aria-live="polite">{{ message }}</p>
      <button type="button" class="panel-back" @click="stop(); $emit('change', { bindings: {} })">Rétablir les touches par défaut</button>
    </section>
    <p class="list-note">Les réglages sont gardés sur cet appareil.</p>
  </main>
</template>
