<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import type { RoomTemplateId } from '@castle-raid/sim'
import type { CastleEditor, Tool } from '../editor/castle-editor.ts'
import { EditorCanvas } from '../editor/editor-canvas.ts'
import { readEditorState } from '../editor/editor-ui-state.ts'
import Banner from '../components/Banner.vue'
import EditorPanel from './EditorPanel.vue'

const props = defineProps<{ editor: CastleEditor; notice?: string }>()
const emit = defineEmits<{ test: []; back: [] }>()

const container = ref<HTMLElement | null>(null)
const error = ref<string | null>(null)
const handMode = ref(false)
// L'éditeur n'est pas réactif (c'est une classe simple) : on relit son état à chaque changement.
const state = shallowRef(readEditorState(props.editor))
let canvas: EditorCanvas | null = null
let unsubscribe: (() => void) | null = null

onMounted(() => {
  unsubscribe = props.editor.subscribe(() => {
    state.value = readEditorState(props.editor)
  })
  state.value = readEditorState(props.editor)
  if (!container.value) return
  try {
    canvas = new EditorCanvas(container.value, props.editor, { isHandMode: () => handMode.value })
  } catch {
    error.value = 'WebGL est indisponible sur cet appareil.'
  }
})

onBeforeUnmount(() => {
  unsubscribe?.()
  canvas?.dispose()
})

// Toucher une salle du panneau passe à l'outil « Salle », comme un toucher sur la grille : le choix de modèle s'y rattache.
function focusSlot(slot: number): void {
  selectTool('room')
  props.editor.focus(slot)
}

function selectTool(tool: Tool): void {
  props.editor.setTool(tool)
  // Choisir un outil quitte le mode « main » : on veut peindre.
  handMode.value = false
}
</script>

<template>
  <div class="screen editor-layout">
    <div ref="container" class="editor-view" :class="{ 'editor-view-hand': handMode }">
      <div v-if="error" class="screen-error"><Banner kind="error">{{ error }} Essaie un autre navigateur, ou mets le tien à jour.</Banner></div>
    </div>
    <EditorPanel
      :state="state"
      :hand-mode="handMode"
      :notice="notice"
      @select-tool="selectTool"
      @focus-slot="focusSlot"
      @choose-room="(slot: number, template: RoomTemplateId) => editor.setRoom(slot, template)"
      @undo="editor.undo()"
      @redo="editor.redo()"
      @clear="editor.clear()"
      @toggle-hand="handMode = !handMode"
      @fit="canvas?.fit()"
      @test="emit('test')"
      @back="emit('back')"
    />
  </div>
</template>
