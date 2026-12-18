<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import type { RoomTemplateId } from '@pylfaur/sim'
import { getSoundPlayer } from '../audio/sound-player.ts'
import { editorSound } from '../audio/ui-sounds.ts'
import type { CastleEditor, Tool } from '../editor/castle-editor.ts'
import type { HeroId } from '@pylfaur/sim'
import { EditorCanvas } from '../editor/editor-canvas.ts'
import { readEditorState } from '../editor/editor-ui-state.ts'
import { shouldHandleEscape } from '../input/escape.ts'
import Banner from '../components/Banner.vue'
import VolumeButton from '../components/VolumeButton.vue'
import EditorPanel from './EditorPanel.vue'

const props = defineProps<{ editor: CastleEditor; notice?: string; hero?: HeroId }>()
const emit = defineEmits<{ test: []; back: [] }>()

const container = ref<HTMLElement | null>(null)
const error = ref<string | null>(null)
// La main est l'outil de base : on arrive pour regarder et déplacer la vue, et on choisit un outil pour peindre.
const handMode = ref(true)
// L'éditeur n'est pas réactif (c'est une classe simple) : on relit son état à chaque changement.
const state = shallowRef(readEditorState(props.editor))
let canvas: EditorCanvas | null = null
let unsubscribe: (() => void) | null = null

// Clavier : Ctrl/Cmd+Z annule, Ctrl/Cmd+Maj+Z ou Ctrl/Cmd+Y refait ; Échap défait d'abord un déplacement de salle en cours, puis quitte l'outil
// (retour à la main), puis revient au menu.
function onKey(event: KeyboardEvent): void {
  if ((event.ctrlKey || event.metaKey) && !event.altKey) {
    const key = event.key.toLowerCase()
    if (key === 'z' || key === 'y') {
      event.preventDefault()
      if (key === 'y' || event.shiftKey) props.editor.redo()
      else props.editor.undo()
    }
    return
  }
  if (!shouldHandleEscape(event)) return
  if (state.value.movingSlot !== null) props.editor.cancelMove()
  else if (!handMode.value) handMode.value = true
  else emit('back')
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  unsubscribe = props.editor.subscribe(() => {
    const next = readEditorState(props.editor)
    const sound = editorSound(state.value, next)
    if (sound) getSoundPlayer().play(sound)
    state.value = next
  })
  state.value = readEditorState(props.editor)
  if (!container.value) return
  try {
    canvas = new EditorCanvas(container.value, props.editor, { isHandMode: () => handMode.value, hero: props.hero })
  } catch {
    error.value = 'WebGL est indisponible sur cet appareil.'
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  unsubscribe?.()
  canvas?.dispose()
})

function selectTool(tool: Tool): void {
  props.editor.setTool(tool)
  // Choisir un outil quitte le mode « main » : on veut peindre.
  handMode.value = false
}
</script>

<template>
  <div class="screen editor-layout">
    <div ref="container" class="editor-view" :class="{ 'editor-view-hand': handMode }">
      <VolumeButton class="volume-on-editor themed" />
      <div v-if="error" class="screen-error"><Banner kind="error" inline>{{ error }} Essaie un autre navigateur, ou mets le tien à jour.</Banner></div>
    </div>
    <EditorPanel
      :state="state"
      :hand-mode="handMode"
      :notice="notice"
      @select-tool="selectTool"
      @choose-room="(slot: number, template: RoomTemplateId) => editor.setRoom(slot, template)"
      @remove-room="(slot: number) => editor.removeRoom(slot)"
      @start-move="(slot: number) => editor.startMove(slot)"
      @cancel-move="editor.cancelMove()"
      @undo="editor.undo()"
      @redo="editor.redo()"
      @clear="editor.clear()"
      @select-hand="handMode = true"
      @fit="canvas?.fit()"
      @test="emit('test')"
      @back="emit('back')"
    />
  </div>
</template>
