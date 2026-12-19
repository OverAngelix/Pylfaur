<script setup lang="ts">
import type { AchievementIcon } from '@pylfaur/sim'
defineProps<{ icon: AchievementIcon; lit?: boolean }>()
</script>
<template>
  <span class="achievement-emblem" :class="{ lit }" aria-hidden="true">
    <img :src="`/achievements/${icon}.webp`" alt="" />
  </span>
</template>
<style scoped>
.achievement-emblem { position:relative; display:block; flex:none; aspect-ratio:1; background:#080b10; }
.achievement-emblem img { display:block; width:100%; }
.achievement-emblem.lit::before,
.achievement-emblem.lit::after {
  content:''; position:absolute; width:24%; height:24%;
  border:solid #ffc16f; filter:drop-shadow(0 0 3px #ff8429);
}
.achievement-emblem.lit::before { top:0; left:0; border-width:2px 0 0 2px; }
.achievement-emblem.lit::after { bottom:0; right:0; border-width:0 2px 2px 0; }
</style>
