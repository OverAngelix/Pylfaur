<script setup lang="ts">
import { ref } from 'vue'
import { demoRoom } from '@castle-raid/sim'
import type { Room } from '@castle-raid/sim'
import { verifyRaid } from './api.ts'
import { fetchMyCastle } from './castles-api.ts'
import { CastleEditor } from './editor/castle-editor.ts'
import { getPlayerId } from './identity.ts'
import EditorScreen from './screens/EditorScreen.vue'
import MenuScreen from './screens/MenuScreen.vue'
import RaidScreen from './screens/RaidScreen.vue'

type Screen = 'menu' | 'demo' | 'editor' | 'test'
const screen = ref<Screen>('menu')
const demo = demoRoom()
const testRoom = ref<Room | null>(null)
const notice = ref<string | undefined>(undefined)
const loading = ref(false)

// Le château en cours d'édition vit ici, au-dessus des écrans : on le retrouve en revenant d'un test.
const editor = new CastleEditor()
let editorLoaded = false

// ?seed=123 rejoue toujours la même graine (utile pour comparer ou déboguer).
const fixedSeed = new URLSearchParams(location.search).get('seed')
function pickSeed(): number {
  if (fixedSeed !== null && /^\d+$/.test(fixedSeed)) return Number(fixedSeed) >>> 0
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1
}

// Première ouverture de l'éditeur : on reprend mon château publié s'il existe, sinon on part d'un château vide.
async function openEditor(): Promise<void> {
  if (!editorLoaded) {
    loading.value = true
    try {
      const mine = await fetchMyCastle(getPlayerId())
      if (mine) editor.load(mine.plan)
      notice.value = mine ? 'Ton château publié est chargé.' : undefined
    } catch (error) {
      notice.value = error instanceof RangeError ? 'Ton château publié n’a pas pu être lu : château vide.' : 'Serveur injoignable : tu pars d’un château vide.'
    }
    editorLoaded = true
    loading.value = false
  }
  screen.value = 'editor'
}

function startTest(): void {
  const validation = editor.validation
  if (!validation.ok) return
  testRoom.value = validation.room
  screen.value = 'test'
}
</script>

<template>
  <MenuScreen
    v-if="screen === 'menu'"
    :can-edit="!loading"
    :can-raid-others="false"
    @play-demo="screen = 'demo'"
    @edit="openEditor"
  />
  <RaidScreen
    v-else-if="screen === 'demo'"
    :room="demo"
    :seed="pickSeed"
    exit-label="Retour au menu"
    :verify="(replay, claimed) => verifyRaid(replay, claimed)"
    @exit="screen = 'menu'"
  />
  <EditorScreen v-else-if="screen === 'editor'" :editor="editor" :notice="notice" @test="startTest" @back="screen = 'menu'" />
  <RaidScreen
    v-else-if="testRoom"
    :room="testRoom"
    :seed="pickSeed"
    exit-label="Retour à l'éditeur"
    @exit="screen = 'editor'"
  />
</template>
