<script setup lang="ts">
import { ROOM_CHOICES, SLOT_NAMES, TOOL_LIST } from '../editor/editor-ui-state.ts'
import type { EditorUiState } from '../editor/editor-ui-state.ts'
import type { Tool } from '../editor/castle-editor.ts'
import type { RoomTemplateId } from '@castle-raid/sim'

defineProps<{ state: EditorUiState; handMode: boolean; notice?: string }>()
defineEmits<{
  selectTool: [tool: Tool]
  focusSlot: [slot: number]
  chooseRoom: [slot: number, template: RoomTemplateId]
  undo: []
  redo: []
  clear: []
  toggleHand: []
  fit: []
  test: []
  back: []
}>()
</script>

<template>
  <aside class="panel">
    <header class="panel-header">
      <button type="button" class="panel-back" @click="$emit('back')">← Menu</button>
      <h2 class="panel-title">Mon château</h2>
    </header>

    <p v-if="notice" class="panel-notice">{{ notice }}</p>

    <section class="panel-budget" :class="{ 'panel-budget-full': state.remaining === 0 }">
      <div class="panel-budget-line">
        <span>Défense</span>
        <strong data-test="budget">{{ state.cost }} / {{ state.budget }}</strong>
      </div>
      <div class="panel-budget-bar"><div class="panel-budget-fill" :style="{ width: `${(state.cost / state.budget) * 100}%` }"></div></div>
    </section>

    <section class="panel-rooms" aria-label="Salles">
      <h3 class="panel-subtitle">Salles</h3>
      <div class="panel-tools">
        <button
          v-for="(name, slot) in SLOT_NAMES"
          :key="name"
          type="button"
          class="tool tool-room"
          :class="{ 'tool-active': state.focusSlot === slot }"
          :aria-pressed="state.focusSlot === slot"
          :data-slot="slot"
          @click="$emit('focusSlot', slot)"
        >
          <span class="tool-cost">{{ name }}</span>
          <span class="tool-label">{{ ROOM_CHOICES.find((c) => c.id === state.rooms[slot])?.label }}</span>
          <span class="tool-cost room-free">{{ state.freeCells[slot] }} cases libres</span>
        </button>
      </div>
      <div v-if="state.focusSlot !== null" class="panel-tools panel-room-models" aria-label="Modèles de salle">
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
    </section>

    <section class="panel-tools" aria-label="Outils">
      <button
        v-for="info in TOOL_LIST.filter((t) => t.group === 'base')"
        :key="info.tool"
        type="button"
        class="tool"
        :class="{ 'tool-active': state.tool === info.tool }"
        :aria-pressed="state.tool === info.tool"
        :title="info.hint"
        :data-tool="info.tool"
        @click="$emit('selectTool', info.tool)"
      >
        <span class="tool-label">{{ info.label }}</span>
        <span v-if="info.cost > 0" class="tool-cost">{{ info.cost }} pts</span>
      </button>
    </section>

    <section class="panel-traps" aria-label="Pièges">
      <h3 class="panel-subtitle">Pièges</h3>
      <div class="panel-tools">
        <button
          v-for="info in TOOL_LIST.filter((t) => t.group === 'trap')"
          :key="info.tool"
          type="button"
          class="tool tool-trap"
          :class="{ 'tool-active': state.tool === info.tool }"
          :aria-pressed="state.tool === info.tool"
          :title="info.hint"
          :data-tool="info.tool"
          @click="$emit('selectTool', info.tool)"
        >
          <span class="tool-label">{{ info.label }}</span>
          <span class="tool-cost">{{ info.cost }} pts</span>
        </button>
      </div>
    </section>

    <section class="panel-guardians" aria-label="Gardiens">
      <h3 class="panel-subtitle">Gardiens</h3>
      <div class="panel-tools">
        <button
          v-for="info in TOOL_LIST.filter((t) => t.group === 'guardian')"
          :key="info.tool"
          type="button"
          class="tool tool-guardian"
          :class="{ 'tool-active': state.tool === info.tool }"
          :aria-pressed="state.tool === info.tool"
          :title="info.hint"
          :data-tool="info.tool"
          @click="$emit('selectTool', info.tool)"
        >
          <span class="tool-label">{{ info.label }}</span>
          <span class="tool-cost">{{ info.cost }} pts</span>
        </button>
      </div>
    </section>

    <section class="panel-actions">
      <button type="button" data-action="undo" :disabled="!state.canUndo" @click="$emit('undo')">Annuler</button>
      <button type="button" data-action="redo" :disabled="!state.canRedo" @click="$emit('redo')">Refaire</button>
      <button type="button" data-action="hand" :aria-pressed="handMode" :class="{ 'action-on': handMode }" @click="$emit('toggleHand')">Main</button>
      <button type="button" data-action="fit" @click="$emit('fit')">Recentrer</button>
      <button type="button" data-action="clear" @click="$emit('clear')">Tout effacer</button>
    </section>

    <p class="panel-help">Un doigt : peindre. Deux doigts : zoomer et déplacer. Souris : clic droit ou molette.</p>

    <p v-if="state.refusal" class="panel-refusal" role="status">{{ state.refusal }}</p>
    <ul v-if="!state.valid" class="panel-errors" role="alert">
      <li v-for="error in state.errors" :key="error">{{ error }}</li>
    </ul>

    <footer class="panel-footer">
      <button type="button" class="panel-test" data-action="test" :disabled="!state.valid" @click="$emit('test')">Tester mon château</button>
      <p v-if="!state.valid" class="panel-test-hint">Corrige les problèmes ci-dessus pour pouvoir le tester.</p>
    </footer>
  </aside>
</template>
