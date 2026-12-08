<script setup lang="ts">
import { ref } from 'vue'
import { demoRoom } from '@castle-raid/sim'
import { verifyRaid } from './api.ts'
import MenuScreen from './screens/MenuScreen.vue'
import RaidScreen from './screens/RaidScreen.vue'

type Screen = 'menu' | 'demo'
const screen = ref<Screen>('menu')
const room = demoRoom()

// ?seed=123 rejoue toujours la même graine (utile pour comparer ou déboguer).
const fixedSeed = new URLSearchParams(location.search).get('seed')
function pickSeed(): number {
  if (fixedSeed !== null && /^\d+$/.test(fixedSeed)) return Number(fixedSeed) >>> 0
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1
}
</script>

<template>
  <MenuScreen v-if="screen === 'menu'" :can-edit="false" :can-raid-others="false" @play-demo="screen = 'demo'" />
  <RaidScreen
    v-else
    :room="room"
    :seed="pickSeed"
    exit-label="Retour au menu"
    :verify="(replay, claimed) => verifyRaid(replay, claimed)"
    @exit="screen = 'menu'"
  />
</template>
