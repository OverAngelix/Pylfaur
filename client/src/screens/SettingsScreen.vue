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

const ALL_GROUPS: readonly { id: 'game' | 'display'; options: readonly Option[] }[] = [
  {
    id: 'game',
    options: [
      { key: 'vibration', label: 'Vibrations', description: 'Le téléphone vibre quand ton héros est touché. Sans effet sur iPhone.', icon: 'vibrate', touchOnly: true },
      { key: 'showFps', label: 'Afficher les FPS', description: 'Compteur d’images par seconde pendant un raid, utile pour repérer un appareil trop lent.', icon: 'bolt' },
    ],
  },
  {
    id: 'display',
    options: [
      { key: 'achievementNotices', label: 'Afficher les annonces de succès', description: 'Affiche les succès débloqués en bas à droite.', icon: 'trophy' },
      { key: 'reduceMotion', label: 'Animations réduites', description: 'Fige le décor, coupe les animations, la secousse et les éclats du raid.', icon: 'sparkle' },
      { key: 'backdrop3d', label: 'Décor animé', description: 'Désactive-le pour économiser la batterie : la citadelle reste, sans braises ni lumières qui bougent.', icon: 'castle' },
    ],
  },
]

const touch = isTouchPrimary()
const GROUPS = ALL_GROUPS.map((group) => ({ ...group, options: group.options.filter((option) => touch || !option.touchOnly) }))

const categories = [
  { id: 'sound', name: 'Son', icon: 'sound' },
  { id: 'game', name: 'Jeu', icon: 'swords' },
  { id: 'display', name: 'Affichage', icon: 'monitor' },
  { id: 'keyboard', name: 'Commandes clavier', icon: 'keyboard' },
] as const satisfies readonly { id: string; name: string; icon: IconName }[]
const visibleCategories = categories.filter(category => !touch || category.id !== 'keyboard')
const selected = ref<(typeof categories)[number]>(categories[0])
</script>

<template>
  <main class="screen list-screen settings-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Réglages</h2>
      <span></span>
    </header>

    <div class="settings-layout">
      <nav class="settings-categories" aria-label="Catégories des réglages">
        <button
          v-for="category in visibleCategories"
          :key="category.id"
          type="button"
          class="settings-category"
          :data-category="category.id"
          :aria-label="category.name"
          :aria-pressed="selected.id === category.id"
          :title="category.name"
          aria-controls="settings-panel"
          @click="selected = category; stop()"
        ><Icon :name="category.icon" /></button>
      </nav>

      <section id="settings-panel" class="settings-group settings-panel" aria-labelledby="settings-panel-title">
        <h3 id="settings-panel-title" class="settings-group-title">{{ selected.name }}</h3>
        <div :key="selected.id" class="settings-content">
          <VolumeSliders v-if="selected.id === 'sound'" class="settings-volumes" :settings="settings" @change="$emit('change', $event)" />
          <ul v-else-if="selected.id === 'game' || selected.id === 'display'" class="list-items">
            <li v-for="option in GROUPS.find(group => group.id === selected.id)?.options" :key="option.key">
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
          <template v-else>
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
          </template>
          <p class="list-note">Les réglages sont gardés sur cet appareil.</p>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.settings-screen { overflow: hidden; }
.settings-screen > .list-header { flex: none; }
.settings-layout {
  flex: 1;
  min-height: 0;
  grid-template-rows: minmax(0, 1fr);
  width: min(860px, 100%);
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: clamp(8px, 2.5vw, 24px);
  align-items: start;
}
.settings-categories {
  display: grid;
  gap: 8px;

}
.settings-category {
  display: grid;
  place-items: center;
  width: clamp(48px, 8vw, 66px);
  aspect-ratio: 1;
  background: linear-gradient(var(--plate-1), var(--plate-2));
  border: 1px solid var(--plate-line);
  border-radius: 0;
  color: var(--ink-soft);
  font-size: clamp(21px, 3vw, 28px);
  cursor: pointer;
}
.settings-category:hover, .settings-category[aria-pressed='true'] { color: var(--amber); }
.settings-category[aria-pressed='true'] {
  border-color: var(--amber);
  box-shadow: inset 3px 0 var(--amber), inset 0 0 18px #efad4020;
}
.settings-category:focus-visible { outline: 2px solid white; outline-offset: -5px; }
.settings-content {
  display: grid;
  gap: 12px;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
}
.settings-panel {
  box-sizing: border-box;
  min-height: 0;
  max-height: 100%;
  min-width: 0;
  padding: clamp(10px, 2.5vw, 22px);
  border: 1px solid var(--plate-line);
  background: linear-gradient(var(--plate-1), #100f13);
  gap: 16px;
  overflow-wrap: anywhere;
}
.settings-panel .settings-group-title {
  color: var(--ink);
  font: 800 clamp(16px, 3vw, 22px) var(--font-title);
  letter-spacing: 0.04em;
}
.settings-panel .panel-back { justify-self: start; align-self: flex-start; white-space: normal; }
.settings-panel .list-note { margin: 0; }
.settings-panel [role='status']:empty { display: none; }
@media (max-width: 500px) {
  .settings-panel .setting { gap: 8px; padding: 8px; }
  .settings-panel .setting-icon { display: none; }
  .settings-panel .setting-label { font-size: 15px; }
}
@media (max-height: 340px) {
  .settings-categories { gap: 4px; }
  .settings-category { width: 48px; }
}
</style>
