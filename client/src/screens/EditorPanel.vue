<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ROOM_CHOICES, TOOL_LIST, slotName } from '../editor/editor-ui-state.ts'
import type { EditorUiState, ToolInfo } from '../editor/editor-ui-state.ts'
import type { Tool } from '../editor/castle-editor.ts'
import { TOOL_ICON } from '../editor/tool-icons.ts'
import { isTouchPrimary } from '../input/pointer.ts'
import type { RoomTemplateId } from '@pylfaur/sim'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

const props = defineProps<{ state: EditorUiState; handMode: boolean; notice?: string }>()
const emit = defineEmits<{
  selectTool: [tool: Tool]
  chooseRoom: [slot: number, template: RoomTemplateId]
  removeRoom: [slot: number]
  startMove: [slot: number]
  cancelMove: []
  undo: []
  redo: []
  clear: []
  selectHand: []
  fit: []
  test: []
  back: []
}>()

type Group = 'trap' | 'guardian'

const baseTools = TOOL_LIST.filter((t) => t.group === 'base')

// Les pièges et les gardiens se rangent chacun dans un sous-menu (accordéon) : un seul est ouvert à la fois.
const CATEGORIES: readonly { group: Group; title: string; empty: string; icon: IconName }[] = [
  { group: 'trap', title: 'Pièges', empty: 'Choisis un piège', icon: 'spikes' },
  { group: 'guardian', title: 'Gardiens', empty: 'Choisis un gardien', icon: 'hero' },
]
const toolsOf = (group: Group): readonly ToolInfo[] => TOOL_LIST.filter((t) => t.group === group)

// L'outil réellement actif : la main prend la place de l'outil choisi tant qu'elle est sélectionnée.
const activeTool = computed<Tool | null>(() => (props.handMode ? null : props.state.tool))

// Téléphone en portrait : le panneau se réduit à une barre (budget, outils, « Tester ») pour laisser la place à la grille.
const collapsed = ref(false)

const open = ref<Group | null>(null)
const touch = isTouchPrimary()
// Un clic ailleurs que sur un sous-menu referme la palette ouverte (elle flotte par-dessus la grille sur ordinateur).
function closeOutside(event: PointerEvent): void {
  if (open.value && !(event.target as Element | null)?.closest?.('.panel-category')) open.value = null
}
onMounted(() => window.addEventListener('pointerdown', closeOutside))
onBeforeUnmount(() => window.removeEventListener('pointerdown', closeOutside))
const toggle = (group: Group): void => {
  open.value = open.value === group ? null : group
}

// Outil actuellement choisi dans une catégorie, pour l'afficher sur sa ligne repliée.
const current = computed(() => {
  const active = TOOL_LIST.find((t) => t.tool === props.state.tool)
  return (group: Group): ToolInfo | null => (active?.group === group ? active : null)
})
const highlighted = computed(() => {
  const active = TOOL_LIST.find((t) => t.tool === activeTool.value)
  return (group: Group): boolean => active?.group === group
})

const isLocked = (tool: Tool): boolean => props.state.lockedTools.includes(tool)

// Un outil choisi dans un sous-menu le laisse ouvert (on pose souvent plusieurs gardiens ou pièges de suite) ; un outil de base le referme.
function pick(tool: Tool, fromDrawer = false): void {
  if (isLocked(tool)) return
  emit('selectTool', tool)
  if (!fromDrawer) open.value = null
}
</script>

<template>
  <aside class="panel themed" :class="{ 'panel-collapsed': collapsed }">
    <button
      type="button"
      class="panel-handle"
      data-action="collapse"
      :aria-expanded="!collapsed"
      :aria-label="collapsed ? 'Déplier le panneau' : 'Réduire le panneau'"
      @click="collapsed = !collapsed"
    >
      <span class="panel-handle-bar" aria-hidden="true"></span><Icon name="chevron" />
    </button>

    <header class="panel-header">
      <button type="button" class="panel-back btn btn-small btn-ghost" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Mon château</h2>
    </header>

    <p v-if="notice" class="panel-notice">{{ notice }}</p>

    <section class="panel-budget panel-card" :class="{ 'panel-budget-full': state.remaining === 0 }">
      <div class="panel-budget-line">
        <span class="panel-budget-title"><Icon name="shield" />Défense</span>
        <span v-if="state.remaining === 0" class="panel-budget-flag" data-test="budget-full">Plein</span>
        <strong class="chip" data-test="budget">{{ state.cost }} / {{ state.budget }}</strong>
      </div>
      <div class="panel-budget-bar"><div class="panel-budget-fill" :style="{ width: `${(state.cost / state.budget) * 100}%` }"></div></div>
    </section>

    <section class="panel-rooms panel-card" aria-label="Salles">
      <h3 class="panel-subtitle">Salles <span class="room-count" data-test="room-count">{{ state.roomCount }} / {{ state.maxRooms }}</span></h3>
      <p v-if="activeTool === 'room' && state.focusSlot === null" class="panel-room-hint" data-test="room-hint">
        {{ touch ? 'Touche' : 'Clique sur' }} une salle pour la modifier, ou {{ touch ? 'une' : 'sur une' }} case verte + pour en ajouter une.
      </p>
      <p v-else-if="activeTool !== 'room' && state.focusSlot === null" class="panel-room-hint">
        Choisis l’outil « Salle » pour ajouter, déplacer ou retirer des salles.
      </p>
      <div v-if="state.focusSlot !== null" class="panel-room-focus" data-test="room-focus">
        <p class="panel-room-title">
          {{ ROOM_CHOICES.find((c) => c.id === state.rooms[state.focusSlot!])?.label }} ({{ slotName(state.focusSlot) }}) ·
          {{ state.freeCells[state.focusSlot] }} cases libres
        </p>
        <div class="panel-tools panel-room-models" aria-label="Modèles de salle">
          <button
            v-for="choice in ROOM_CHOICES"
            :key="choice.id"
            type="button"
            class="tool tool-model"
            :class="{ 'tool-active': state.rooms[state.focusSlot] === choice.id }"
            :aria-pressed="state.rooms[state.focusSlot] === choice.id"
            :data-model="choice.id"
            @click="$emit('chooseRoom', state.focusSlot, choice.id)"
          >
            <span class="tool-label">{{ choice.label }}</span>
            <span class="tool-cost">{{ choice.cells }} cases</span>
          </button>
        </div>
        <div class="panel-tools panel-room-actions">
          <button
            type="button"
            class="tool"
            :class="{ 'tool-active': state.movingSlot === state.focusSlot }"
            :aria-pressed="state.movingSlot === state.focusSlot"
            data-action="move-room"
            @click="state.movingSlot === state.focusSlot ? $emit('cancelMove') : $emit('startMove', state.focusSlot)"
          >
            <span class="tool-label">{{ state.movingSlot === state.focusSlot ? 'Annuler le déplacement' : 'Déplacer' }}</span>
          </button>
          <button
            type="button"
            class="tool"
            :class="{ 'action-unavailable': !state.canRemoveFocus }"
            data-action="remove-room"
            @click="$emit('removeRoom', state.focusSlot)"
          >
            <span class="tool-label">Retirer</span>
          </button>
        </div>
        <p v-if="state.movingSlot !== null" class="panel-room-hint" data-test="move-hint">{{ touch ? 'Touche' : 'Clique sur' }} une case bleue pour y poser la salle avec son contenu.</p>
      </div>
    </section>

    <section class="panel-tools panel-base" aria-label="Outils">
      <button
        type="button"
        class="tool tool-base tool-hand"
        :class="{ 'tool-active': handMode }"
        :aria-pressed="handMode"
        data-action="hand"
        title="Main : glisse pour déplacer la vue"
        @click="$emit('selectHand')"
      >
        <span class="tool-icon"><Icon name="hand" /></span>
        <span class="tool-label">Main</span>
      </button>
      <button
        v-for="info in baseTools"
        :key="info.tool"
        type="button"
        class="tool tool-base"
        :class="{ 'tool-active': activeTool === info.tool, 'tool-locked': isLocked(info.tool) }"
        :aria-pressed="activeTool === info.tool"
        :aria-disabled="isLocked(info.tool)"
        :title="isLocked(info.tool) ? `Niveau ${info.unlockLevel} requis` : info.hint"
        :data-tool="info.tool"
        @click="pick(info.tool)"
      >
        <span class="tool-icon"><Icon :name="isLocked(info.tool) ? 'lock' : TOOL_ICON[info.tool]" /></span>
        <span class="tool-label">{{ info.label }}</span>
        <span v-if="isLocked(info.tool)" class="tool-cost">Niv. {{ info.unlockLevel }}</span>
        <span v-else-if="info.cost > 0" class="tool-cost">{{ info.cost }}<span class="visually-hidden"> pts</span></span>
      </button>
    </section>

    <section
      v-for="category in CATEGORIES"
      :key="category.group"
      class="panel-category panel-card"
      :class="[`panel-${category.group === 'trap' ? 'traps' : 'guardians'}`, { 'category-open': open === category.group, 'category-active': highlighted(category.group) }]"
      :aria-label="category.title"
    >
      <button
        type="button"
        class="category-head"
        :data-category="category.group"
        :aria-expanded="open === category.group"
        :aria-controls="`drawer-${category.group}`"
        @click="toggle(category.group)"
      >
        <span class="tool-icon"><Icon :name="current(category.group) ? TOOL_ICON[current(category.group)!.tool] : category.icon" /></span>
        <span class="category-text">
          <span class="category-title">{{ category.title }}</span>
          <span class="category-current">{{ current(category.group) ? `${current(category.group)!.label} · ${current(category.group)!.cost} pts` : category.empty }}</span>
        </span>
        <span class="category-chevron"><Icon name="chevron" /></span>
      </button>
      <div v-show="open === category.group" :id="`drawer-${category.group}`" class="panel-tools category-drawer">
        <button
          v-for="info in toolsOf(category.group)"
          :key="info.tool"
          type="button"
          class="tool"
          :class="[category.group === 'trap' ? 'tool-trap' : 'tool-guardian', { 'tool-active': activeTool === info.tool, 'tool-locked': isLocked(info.tool) }]"
          :aria-pressed="activeTool === info.tool"
          :aria-disabled="isLocked(info.tool)"
          :title="isLocked(info.tool) ? `Niveau ${info.unlockLevel} requis` : info.hint"
          :data-tool="info.tool"
          @click="pick(info.tool, true)"
        >
          <span class="tool-icon"><Icon :name="isLocked(info.tool) ? 'lock' : TOOL_ICON[info.tool]" /></span>
          <span class="tool-label">{{ info.label }}</span>
          <span v-if="isLocked(info.tool)" class="tool-cost">Niv. {{ info.unlockLevel }}</span>
          <span v-else class="tool-cost">{{ info.cost }}<span class="visually-hidden"> pts</span></span>
        </button>
      </div>
    </section>

    <section class="panel-actions">
      <button type="button" data-action="undo" title="Annuler" :disabled="!state.canUndo" @click="$emit('undo')"><Icon name="undo" /><span class="action-label">Annuler</span></button>
      <button type="button" data-action="redo" title="Refaire" :disabled="!state.canRedo" @click="$emit('redo')"><Icon name="redo" /><span class="action-label">Refaire</span></button>
      <button type="button" data-action="fit" title="Recentrer la vue" @click="$emit('fit')"><Icon name="fit" /><span class="action-label">Recentrer</span></button>
      <button type="button" data-action="clear" title="Tout effacer" @click="$emit('clear')"><Icon name="trash" /><span class="action-label">Tout effacer</span></button>
    </section>

    <p v-if="touch" class="panel-help">Main : glisse pour déplacer la vue. Autre outil : un doigt peint, deux doigts zooment.</p>
    <p v-else class="panel-help">Clic gauche : poser avec l’outil (glisse pour peindre). Molette : zoom. Clic droit : déplacer la vue (en 3D, la tourner). Main : glisse pour déplacer la vue.</p>

    <p v-if="state.refusal" class="panel-refusal" role="status">{{ state.refusal }}</p>
    <ul v-if="!state.valid" class="panel-errors" role="alert">
      <li v-for="error in state.errors" :key="error">{{ error }}</li>
    </ul>

    <footer class="panel-footer">
      <button type="button" class="panel-test btn btn-primary" data-action="test" :disabled="!state.valid" @click="$emit('test')">Tester mon château</button>
      <p v-if="!state.valid" class="panel-test-hint">Corrige les problèmes ci-dessus pour pouvoir le tester.</p>
    </footer>
  </aside>
</template>
