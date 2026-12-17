<script setup lang="ts">
import type { AchievementIcon } from '@pylfaur/sim'
import Icon from '../ui/Icon.vue'
defineProps<{ icon: AchievementIcon; lit?: boolean }>()
</script>
<template>
  <span class="achievement-emblem" :class="{ lit }" aria-hidden="true"><Icon :name="icon" /></span>
</template>
<style scoped>
.achievement-emblem {
  position:relative; isolation:isolate; display:grid; place-items:center; aspect-ratio:1;
  background:radial-gradient(ellipse at 50% 35%,#332820,#131517 74%); color:#d5a77d;
  border:1px solid #66503e; box-shadow:inset 0 0 0 3px #161719;
}
.achievement-emblem::before {
  content:''; position:absolute; inset:12%; border:1px solid #72563b; opacity:.5;
  clip-path:polygon(0 0,26% 0,0 26%,0 0,100% 0,100% 26%,74% 0,100% 0,100% 100%,74% 100%,100% 74%,100% 100%,0 100%,0 74%,26% 100%,0 100%);
}
.achievement-emblem .icon { width:57%; height:57%; filter:drop-shadow(0 2px 0 #673e27); }
.achievement-emblem.lit { color:#ffdc95; border-color:#d6a64d; box-shadow:0 0 12px #e6ac433d,inset 0 0 12px #dca85526; }
</style>
