<script setup lang="ts">
import { ref } from 'vue'
import { demoRoom, validateCastle } from '@castle-raid/sim'
import type { CastlePlan, Room } from '@castle-raid/sim'
import { verifyCastleRaid, verifyRaid } from './api.ts'
import { fetchCastle, fetchMyCastle, listOtherCastles, publishCastle } from './castles-api.ts'
import type { CastleSummary } from './castles-api.ts'
import { CastleEditor } from './editor/castle-editor.ts'
import { getPlayerId } from './identity.ts'
import type { RaidAction } from './game/raid-game.ts'
import EditorScreen from './screens/EditorScreen.vue'
import MenuScreen from './screens/MenuScreen.vue'
import RaidListScreen from './screens/RaidListScreen.vue'
import RaidScreen from './screens/RaidScreen.vue'

type Screen = 'menu' | 'demo' | 'editor' | 'test' | 'list' | 'raid-other'
const screen = ref<Screen>('menu')
const demo = demoRoom()
const testRoom = ref<Room | null>(null)
// Plan testé : c'est lui, et non l'état de l'éditeur à la fin du test, que la publication enverra avec sa preuve.
let testPlan: CastlePlan | null = null
const notice = ref<string | undefined>(undefined)
const loading = ref(false)
const list = ref<CastleSummary[] | null>(null)
const listError = ref<string | undefined>(undefined)
const listBusy = ref(false)
const target = ref<{ id: string; room: Room } | null>(null)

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
  testPlan = editor.plan
  screen.value = 'test'
}

// Après une victoire en test : le serveur rejoue la preuve sur ce plan avant d'accepter la publication.
const publishAction: RaidAction = {
  label: 'Publier mon château',
  run: async (session) => {
    if (!testPlan) return { ok: false, message: 'Aucun château à publier.' }
    const published = await publishCastle(getPlayerId(), testPlan, session.replay())
    return {
      ok: true,
      message: published.created
        ? `Château publié ✔ (n° ${published.id}). Les autres joueurs peuvent maintenant le piller.`
        : `Château mis à jour ✔ (n° ${published.id}).`,
    }
  },
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Erreur inconnue')

async function openList(): Promise<void> {
  screen.value = 'list'
  list.value = null
  listError.value = undefined
  try {
    list.value = await listOtherCastles(getPlayerId())
  } catch (error) {
    listError.value = errorText(error)
    list.value = []
  }
}

async function raidCastle(id: string): Promise<void> {
  listBusy.value = true
  listError.value = undefined
  try {
    const castle = await fetchCastle(id, getPlayerId())
    const validation = castle ? validateCastle(castle.plan) : null
    if (!castle || !validation?.ok) {
      listError.value = castle ? 'Ce château est illisible.' : 'Ce château n’existe plus.'
      list.value = await listOtherCastles(getPlayerId())
      return
    }
    target.value = { id: castle.id, room: validation.room }
    screen.value = 'raid-other'
  } catch (error) {
    listError.value = errorText(error)
  } finally {
    listBusy.value = false
  }
}
</script>

<template>
  <MenuScreen
    v-if="screen === 'menu'"
    :can-edit="!loading"
    :can-raid-others="true"
    @play-demo="screen = 'demo'"
    @edit="openEditor"
    @raid-others="openList"
  />
  <RaidScreen
    v-else-if="screen === 'demo'"
    key="demo"
    :room="demo"
    :seed="pickSeed"
    exit-label="Retour au menu"
    :verify="(replay, claimed) => verifyRaid(replay, claimed)"
    @exit="screen = 'menu'"
  />
  <EditorScreen v-else-if="screen === 'editor'" :editor="editor" :notice="notice" @test="startTest" @back="screen = 'menu'" />
  <RaidListScreen
    v-else-if="screen === 'list'"
    :castles="list"
    :error="listError"
    :busy="listBusy"
    @select="raidCastle"
    @refresh="openList"
    @back="screen = 'menu'"
  />
  <RaidScreen
    v-else-if="screen === 'raid-other' && target"
    :key="`raid-${target.id}`"
    :room="target.room"
    :seed="pickSeed"
    exit-label="Retour à la liste"
    :verify="(replay, claimed) => verifyCastleRaid(target!.id, replay, claimed)"
    @exit="openList"
  />
  <RaidScreen
    v-else-if="testRoom"
    key="test"
    :room="testRoom"
    :seed="pickSeed"
    exit-label="Retour à l'éditeur"
    :action="publishAction"
    @exit="screen = 'editor'"
  />
</template>
